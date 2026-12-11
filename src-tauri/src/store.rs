use std::collections::HashMap;
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Component, Path, PathBuf};
use std::sync::{Arc, Mutex};

use serde_json::Value;

use crate::model::{
    HookEvent, HudState, SessionMeta, SessionSnapshot, SessionStatus, StepEvent, Surface,
    TokenUsage,
};
use crate::parser::{
    classify_session_status, compute_step_durations, extract_subagent_edges, parse_jsonl_chunk,
    read_full_step_line,
};

pub const MAX_STEPS_IN_MEMORY: usize = 500;
pub const TERMINATED_EVICTION_GRACE_MS: i64 = 300_000;

struct SessionRecord {
    snapshot: SessionSnapshot,
    byte_offset: u64,
    terminated_at_ms: Option<i64>,
}

#[derive(Default)]
struct HookOverlay {
    server_running: bool,
    events_count: u64,
    active_tool: Option<String>,
    active_session_id: Option<String>,
    last_event_ms: i64,
}

#[derive(Default)]
struct StoreState {
    sessions: HashMap<String, SessionRecord>,
    hook: HookOverlay,
}

pub struct IngestResult {
    pub meta: SessionMeta,
    pub appended_steps: Vec<StepEvent>,
}

pub struct RefreshResult {
    pub updated: Vec<SessionMeta>,
    pub evicted_ids: Vec<String>,
}

fn strip_step_payload(step: &mut StepEvent) {
    step.thinking = None;
    step.content = None;
    for tc in &mut step.tool_calls {
        tc.args = Value::Null;
    }
}

#[derive(Clone, Default)]
pub struct SessionStore {
    inner: Arc<Mutex<StoreState>>,
}

pub fn extract_surface_and_session_id(path: &Path) -> Option<(Surface, String)> {
    let parts: Vec<String> = path
        .components()
        .filter_map(|c| match c {
            Component::Normal(os) => os.to_str().map(str::to_string),
            _ => None,
        })
        .collect();

    let brain_idx = parts.iter().position(|p| p == "brain")?;
    let session_id = parts.get(brain_idx + 1)?.clone();
    let surface = match brain_idx
        .checked_sub(1)
        .and_then(|i| parts.get(i))
        .map(String::as_str)
    {
        Some("antigravity-cli") => Surface::Cli,
        Some("antigravity") => Surface::App,
        Some("antigravity-ide") => Surface::Ide,
        _ => Surface::Unknown,
    };

    Some((surface, session_id))
}

impl SessionStore {
    pub fn set_hook_server_running(&self, running: bool) {
        if let Ok(mut guard) = self.inner.lock() {
            guard.hook.server_running = running;
        }
    }

    pub fn apply_hook_event(&self, event: HookEvent, now_ms: i64) {
        let Ok(mut guard) = self.inner.lock() else {
            return;
        };
        guard.hook.events_count = guard.hook.events_count.saturating_add(1);
        guard.hook.last_event_ms = now_ms;

        let kind = event.event.to_ascii_lowercase();
        if kind.contains("before") || kind.contains("pre") {
            guard.hook.active_tool = event.tool_name.or_else(|| Some("tool".to_string()));
            if event.session_id.is_some() {
                guard.hook.active_session_id = event.session_id;
            }
        } else if kind.contains("after") || kind.contains("post") || kind.contains("stop") {
            guard.hook.active_tool = None;
        }
    }

    pub fn ingest_transcript_path(&self, path: &Path, now_ms: i64) -> Option<IngestResult> {
        let (surface, session_id) = extract_surface_and_session_id(path)?;
        let full_path: PathBuf = path.with_file_name("transcript_full.jsonl");

        let mut file = File::open(path).ok()?;
        let file_len = file.metadata().ok()?.len();

        let mut guard = self.inner.lock().ok()?;
        let record = guard
            .sessions
            .entry(session_id.clone())
            .or_insert_with(|| SessionRecord {
                snapshot: SessionSnapshot {
                    id: session_id.clone(),
                    surface,
                    transcript_path: path.to_string_lossy().to_string(),
                    full_transcript_path: full_path.to_string_lossy().to_string(),
                    status: SessionStatus::Idle,
                    last_activity_ms: now_ms,
                    started_at_ms: None,
                    active_tool: None,
                    model: None,
                    total_tokens: TokenUsage::default(),
                    subagent_edges: Vec::new(),
                    profile_tag: crate::configurator::get_or_tag_session_profile(&session_id),
                    steps: Vec::new(),
                },
                byte_offset: 0,
                terminated_at_ms: None,
            });

        if file_len < record.byte_offset {
            record.byte_offset = 0;
            record.snapshot.steps.clear();
            record.snapshot.subagent_edges.clear();
            record.snapshot.total_tokens = TokenUsage::default();
            record.terminated_at_ms = None;
        }

        if file_len == record.byte_offset {
            return None;
        }

        file.seek(SeekFrom::Start(record.byte_offset)).ok()?;
        let mut buf = Vec::with_capacity((file_len - record.byte_offset) as usize);
        file.read_to_end(&mut buf).ok()?;

        let (mut new_steps, consumed) = parse_jsonl_chunk(&buf);
        if consumed == 0 {
            return None;
        }

        record.byte_offset += consumed as u64;
        if new_steps.is_empty() {
            return None;
        }

        for step in &new_steps {
            if let Some(tokens) = &step.tokens {
                record.snapshot.total_tokens.add_assign(tokens);
            }
            if step.model.is_some() {
                record.snapshot.model = step.model.clone();
            }
            if record.snapshot.started_at_ms.is_none() {
                record.snapshot.started_at_ms = step.timestamp_ms;
            }
        }

        // Extract subagent edges before stripping tool_calls.args
        let new_edges = extract_subagent_edges(&record.snapshot.id, &new_steps);
        for edge in new_edges {
            if !record.snapshot.subagent_edges.contains(&edge) {
                record.snapshot.subagent_edges.push(edge);
            }
        }

        for step in &mut new_steps {
            strip_step_payload(step);
        }

        record.snapshot.steps.extend(new_steps.iter().cloned());
        compute_step_durations(&mut record.snapshot.steps);
        if record.snapshot.steps.len() > MAX_STEPS_IN_MEMORY {
            let excess = record.snapshot.steps.len() - MAX_STEPS_IN_MEMORY;
            record.snapshot.steps.drain(..excess);
        }

        // Sync computed durations back into appended_steps
        let tail_start = record.snapshot.steps.len().saturating_sub(new_steps.len());
        let appended_steps = record.snapshot.steps[tail_start..].to_vec();

        record.snapshot.last_activity_ms = now_ms;

        let (status, active_tool) =
            classify_session_status(&record.snapshot.steps, now_ms, now_ms);
        record.snapshot.status = status;
        record.snapshot.active_tool = active_tool;
        if matches!(status, SessionStatus::Done | SessionStatus::Failed) {
            record.terminated_at_ms.get_or_insert(now_ms);
        } else {
            record.terminated_at_ms = None;
        }

        let meta = SessionMeta::from_snapshot(&record.snapshot);
        // Transcript commit reconciles any older ephemeral hook tool overlay
        if status == SessionStatus::Done {
            guard.hook.active_tool = None;
        }

        Some(IngestResult {
            meta,
            appended_steps,
        })
    }

    pub fn refresh_statuses(&self, now_ms: i64) -> RefreshResult {
        let Ok(mut guard) = self.inner.lock() else {
            return RefreshResult {
                updated: Vec::new(),
                evicted_ids: Vec::new(),
            };
        };

        if now_ms.saturating_sub(guard.hook.last_event_ms) > 45_000 {
            guard.hook.active_tool = None;
        }

        let mut updated = Vec::new();
        let mut evicted_ids = Vec::new();

        for (id, record) in guard.sessions.iter_mut() {
            let (next_status, next_tool) = classify_session_status(
                &record.snapshot.steps,
                record.snapshot.last_activity_ms,
                now_ms,
            );
            if next_status != record.snapshot.status || next_tool != record.snapshot.active_tool {
                record.snapshot.status = next_status;
                record.snapshot.active_tool = next_tool;
                if matches!(next_status, SessionStatus::Done | SessionStatus::Failed) {
                    record.terminated_at_ms.get_or_insert(now_ms);
                } else {
                    record.terminated_at_ms = None;
                }
                updated.push(SessionMeta::from_snapshot(&record.snapshot));
            } else if matches!(
                record.snapshot.status,
                SessionStatus::Done | SessionStatus::Failed
            ) {
                record.terminated_at_ms.get_or_insert(now_ms);
            }

            if let Some(term_ms) = record.terminated_at_ms {
                if now_ms.saturating_sub(term_ms) >= TERMINATED_EVICTION_GRACE_MS {
                    evicted_ids.push(id.clone());
                }
            }
        }

        for id in &evicted_ids {
            guard.sessions.remove(id);
        }
        updated.retain(|m| !evicted_ids.contains(&m.id));

        RefreshResult {
            updated,
            evicted_ids,
        }
    }

    pub fn close_session(&self, session_id: &str) -> bool {
        let Ok(mut guard) = self.inner.lock() else {
            return false;
        };
        guard.sessions.remove(session_id).is_some()
    }

    pub fn list_snapshots(&self) -> Vec<SessionSnapshot> {
        let Ok(guard) = self.inner.lock() else {
            return Vec::new();
        };
        let mut list: Vec<SessionSnapshot> = guard
            .sessions
            .values()
            .map(|r| r.snapshot.clone())
            .collect();
        list.sort_by(|a, b| b.last_activity_ms.cmp(&a.last_activity_ms));
        list
    }

    pub fn hud_state(&self, now_ms: i64) -> HudState {
        let Ok(guard) = self.inner.lock() else {
            return HudState::default();
        };

        let mut snapshots: Vec<&SessionSnapshot> =
            guard.sessions.values().map(|r| &r.snapshot).collect();
        snapshots.sort_by(|a, b| b.last_activity_ms.cmp(&a.last_activity_ms));

        let hook_live = guard.hook.active_tool.is_some()
            && now_ms.saturating_sub(guard.hook.last_event_ms) <= 45_000;

        if snapshots.is_empty() {
            return HudState {
                active_session_id: guard.hook.active_session_id.clone(),
                status: if hook_live {
                    SessionStatus::Running
                } else {
                    SessionStatus::Idle
                },
                active_tool: if hook_live {
                    guard.hook.active_tool.clone()
                } else {
                    None
                },
                hook_connected: guard.hook.server_running,
                hook_events_count: guard.hook.events_count,
                ..HudState::default()
            };
        }

        let has_error = snapshots.iter().any(|s| s.status == SessionStatus::Failed);
        let primary = snapshots
            .iter()
            .find(|s| s.status == SessionStatus::Running)
            .or_else(|| snapshots.iter().find(|s| s.status == SessionStatus::Waiting))
            .unwrap_or(&snapshots[0]);

        let subagent_count: usize = snapshots.iter().map(|s| s.subagent_edges.len()).sum();
        let elapsed_secs = primary
            .started_at_ms
            .map(|start| now_ms.saturating_sub(start).max(0) as u64 / 1000)
            .unwrap_or(0);

        HudState {
            active_session_id: Some(primary.id.clone()),
            surface: Some(primary.surface),
            status: if hook_live {
                SessionStatus::Running
            } else {
                primary.status
            },
            active_tool: if hook_live {
                guard.hook.active_tool.clone()
            } else {
                primary.active_tool.clone()
            },
            model: primary.model.clone(),
            total_tokens: primary.total_tokens.clone(),
            subagent_count,
            live_session_count: snapshots.len(),
            elapsed_secs,
            has_error,
            hook_connected: guard.hook.server_running,
            hook_events_count: guard.hook.events_count,
        }
    }

    pub fn read_full_step(&self, session_id: &str, step_index: u64) -> Result<Value, String> {
        let (full_path, compact_path) = {
            let guard = self.inner.lock().map_err(|_| "Session store poisoned")?;
            let record = guard
                .sessions
                .get(session_id)
                .ok_or_else(|| format!("Unknown live session: {}", session_id))?;
            (
                PathBuf::from(&record.snapshot.full_transcript_path),
                PathBuf::from(&record.snapshot.transcript_path),
            )
        };

        if full_path.exists() {
            if let Ok(val) = read_full_step_line(&full_path, step_index) {
                return Ok(val);
            }
        }
        read_full_step_line(&compact_path, step_index)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    fn make_temp_transcript(session_id: &str, lines: &[String]) -> PathBuf {
        let base = std::env::temp_dir()
            .join("apogee_store_tests")
            .join(session_id)
            .join(".gemini")
            .join("antigravity-cli")
            .join("brain")
            .join(session_id);
        std::fs::create_dir_all(&base).unwrap();
        let path = base.join("transcript.jsonl");
        let mut f = File::create(&path).unwrap();
        for line in lines {
            writeln!(f, "{}", line).unwrap();
        }
        path
    }

    #[test]
    fn strips_heavy_fields_caps_steps_and_lazy_loads_from_transcript() {
        let sid = format!("test-cap-{}", std::process::id());
        let mut lines = Vec::new();
        for i in 0..505u64 {
            lines.push(format!(
                "{{\"step_index\":{},\"source\":\"MODEL\",\"type\":\"TOOL_CALL\",\"status\":\"DONE\",\"thinking\":\"secret-thought-{}\",\"content\":\"body-{}\",\"input_tokens\":10,\"output_tokens\":5,\"tool_calls\":[{{\"name\":\"read_file\",\"args\":{{\"Path\":\"a.rs\"}}}}]}}",
                i, i, i
            ));
        }
        let path = make_temp_transcript(&sid, &lines);
        let store = SessionStore::default();
        let res = store.ingest_transcript_path(&path, 1_000).unwrap();

        assert_eq!(res.meta.total_tokens.input_tokens, 5050);
        assert_eq!(res.meta.total_tokens.output_tokens, 2525);

        let snapshots = store.list_snapshots();
        assert_eq!(snapshots.len(), 1);
        assert_eq!(snapshots[0].steps.len(), MAX_STEPS_IN_MEMORY);
        assert_eq!(snapshots[0].steps[0].step_index, 5);
        assert!(snapshots[0].steps[0].thinking.is_none());
        assert!(snapshots[0].steps[0].content.is_none());
        assert_eq!(snapshots[0].steps[0].tool_calls[0].args, Value::Null);

        let full = store.read_full_step(&sid, 2).unwrap();
        assert_eq!(full["thinking"], "secret-thought-2");

        let _ = std::fs::remove_dir_all(
            std::env::temp_dir()
                .join("apogee_store_tests")
                .join(&sid),
        );
    }

    #[test]
    fn evicts_terminated_sessions_after_grace_and_supports_manual_close() {
        let sid = format!("test-evict-{}", std::process::id());
        let lines = vec![
            "{\"step_index\":0,\"source\":\"MODEL\",\"type\":\"PLANNER_RESPONSE\",\"status\":\"DONE\",\"content\":\"done\"}".to_string(),
        ];
        let path = make_temp_transcript(&sid, &lines);
        let store = SessionStore::default();
        store.ingest_transcript_path(&path, 1_000).unwrap();

        let r1 = store.refresh_statuses(1_000 + 60_000);
        assert!(r1.evicted_ids.is_empty());

        let r2 = store.refresh_statuses(1_000 + TERMINATED_EVICTION_GRACE_MS);
        assert_eq!(r2.evicted_ids, vec![sid.clone()]);
        assert!(store.list_snapshots().is_empty());

        // Re-ingest and test manual close
        store.ingest_transcript_path(&path, 2_000).unwrap();
        assert!(store.close_session(&sid));
        assert!(!store.close_session(&sid));
        assert!(store.list_snapshots().is_empty());

        let _ = std::fs::remove_dir_all(
            std::env::temp_dir()
                .join("apogee_store_tests")
                .join(&sid),
        );
    }
}
