use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::mpsc::{self, RecvTimeoutError};
use std::thread;
use std::time::{Duration, Instant};

use chrono::Utc;
use notify::{EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use tauri::{AppHandle, Emitter};

use crate::model::StepAppendedPayload;
use crate::store::SessionStore;

const SURFACES: [&str; 3] = ["antigravity-cli", "antigravity", "antigravity-ide"];
const DEBOUNCE_WINDOW: Duration = Duration::from_millis(150);

fn brain_roots() -> Vec<PathBuf> {
    let Some(home) = dirs::home_dir() else {
        return Vec::new();
    };
    SURFACES
        .iter()
        .map(|s| home.join(".gemini").join(s).join("brain"))
        .filter(|p| p.exists())
        .collect()
}

fn emit_ingest_result(app: &AppHandle, store: &SessionStore, path: &PathBuf, now_ms: i64) {
    if let Some(result) = store.ingest_transcript_path(path, now_ms) {
        let session_id = result.meta.id.clone();
        let _ = app.emit("session:meta", &result.meta);
        for step in result.appended_steps {
            let _ = app.emit(
                "step:appended",
                &StepAppendedPayload {
                    session_id: session_id.clone(),
                    step,
                },
            );
        }
        let _ = app.emit("hud:state", &store.hud_state(now_ms));
    }
}

pub fn start_watcher(app: AppHandle, store: SessionStore) {
    let roots = brain_roots();
    if roots.is_empty() {
        return;
    }

    let app_tick = app.clone();
    let store_tick = store.clone();
    thread::spawn(move || loop {
        thread::sleep(Duration::from_secs(10));
        let now_ms = Utc::now().timestamp_millis();
        let refresh = store_tick.refresh_statuses(now_ms);
        if !refresh.updated.is_empty() || !refresh.evicted_ids.is_empty() {
            for meta in refresh.updated {
                let _ = app_tick.emit("session:meta", &meta);
            }
            for id in refresh.evicted_ids {
                let _ = app_tick.emit("session:removed", &id);
            }
            let _ = app_tick.emit("hud:state", &store_tick.hud_state(now_ms));
        }
    });

    thread::spawn(move || {
        let (tx, rx) = mpsc::channel();
        let Ok(mut watcher) = RecommendedWatcher::new(tx, notify::Config::default()) else {
            return;
        };

        for root in roots {
            let _ = watcher.watch(&root, RecursiveMode::Recursive);
        }

        let mut pending: HashMap<PathBuf, Instant> = HashMap::new();

        loop {
            let msg = if pending.is_empty() {
                rx.recv().map_err(|_| RecvTimeoutError::Disconnected)
            } else {
                rx.recv_timeout(DEBOUNCE_WINDOW)
            };

            match msg {
                Ok(Ok(event)) => {
                    if matches!(event.kind, EventKind::Create(_) | EventKind::Modify(_)) {
                        let now = Instant::now();
                        for path in event.paths {
                            let is_transcript = path
                                .file_name()
                                .and_then(|n| n.to_str())
                                .map(|n| n == "transcript.jsonl")
                                .unwrap_or(false);
                            if is_transcript {
                                pending.insert(path, now);
                            }
                        }
                    }
                }
                Ok(Err(_)) => {}
                Err(RecvTimeoutError::Timeout) => {}
                Err(RecvTimeoutError::Disconnected) => break,
            }

            if !pending.is_empty() {
                let now = Instant::now();
                let ready: Vec<PathBuf> = pending
                    .iter()
                    .filter(|(_, ts)| now.duration_since(**ts) >= DEBOUNCE_WINDOW)
                    .map(|(p, _)| p.clone())
                    .collect();

                if !ready.is_empty() {
                    let now_ms = Utc::now().timestamp_millis();
                    for path in ready {
                        pending.remove(&path);
                        emit_ingest_result(&app, &store, &path, now_ms);
                    }
                }
            }
        }
    });
}
