use std::collections::HashSet;
use std::fs::File;
use std::io::{BufRead, BufReader};
use std::path::Path;

use chrono::DateTime;
use serde::Deserialize;
use serde_json::Value;

use crate::model::{SessionStatus, StepEvent, SubagentEdge, TokenUsage, ToolCall};

const RUNNING_WINDOW_MS: i64 = 45_000;
const WAITING_WINDOW_MS: i64 = 180_000;

#[derive(Debug, Default, Deserialize)]
struct RawToolCall {
    #[serde(default)]
    name: String,
    #[serde(default)]
    args: Value,
}

#[derive(Debug, Default, Deserialize)]
struct RawTranscriptLine {
    #[serde(default)]
    step_index: u64,
    #[serde(default)]
    source: String,
    #[serde(rename = "type", default)]
    step_type: String,
    #[serde(default)]
    status: String,
    #[serde(default)]
    created_at: Option<String>,
    #[serde(default)]
    model: Option<String>,
    #[serde(default)]
    input_tokens: Option<u64>,
    #[serde(default)]
    cache_read_tokens: Option<u64>,
    #[serde(default)]
    output_tokens: Option<u64>,
    #[serde(default)]
    thinking: Option<Value>,
    #[serde(default)]
    content: Option<Value>,
    #[serde(default)]
    tool_calls: Vec<RawToolCall>,
    #[serde(default)]
    truncated_fields: Option<Value>,
}

fn value_to_text(val: Option<Value>) -> Option<String> {
    match val? {
        Value::Null => None,
        Value::String(s) => {
            if s.is_empty() {
                None
            } else {
                Some(s)
            }
        }
        other => Some(other.to_string()),
    }
}

fn parse_truncated_fields(val: Option<Value>) -> Vec<String> {
    match val {
        Some(Value::String(s)) if !s.is_empty() => vec![s],
        Some(Value::Array(arr)) => arr
            .into_iter()
            .filter_map(|item| item.as_str().map(str::to_string))
            .collect(),
        _ => Vec::new(),
    }
}

fn parse_timestamp_ms(created_at: &Option<String>) -> Option<i64> {
    let raw = created_at.as_deref()?;
    DateTime::parse_from_rfc3339(raw)
        .ok()
        .map(|dt| dt.timestamp_millis())
}

pub fn parse_transcript_line(line: &str) -> Option<StepEvent> {
    let trimmed = line.trim();
    if trimmed.is_empty() {
        return None;
    }

    let raw: RawTranscriptLine = serde_json::from_str(trimmed).ok()?;
    let timestamp_ms = parse_timestamp_ms(&raw.created_at);
    let has_tokens =
        raw.input_tokens.is_some() || raw.cache_read_tokens.is_some() || raw.output_tokens.is_some();
    let tokens = if has_tokens {
        Some(TokenUsage {
            input_tokens: raw.input_tokens.unwrap_or(0),
            cache_read_tokens: raw.cache_read_tokens.unwrap_or(0),
            output_tokens: raw.output_tokens.unwrap_or(0),
        })
    } else {
        None
    };

    let tool_calls = raw
        .tool_calls
        .into_iter()
        .map(|tc| ToolCall {
            name: tc.name,
            args: tc.args,
        })
        .collect();

    Some(StepEvent {
        step_index: raw.step_index,
        source: raw.source,
        step_type: raw.step_type,
        status: raw.status,
        created_at: raw.created_at,
        timestamp_ms,
        duration_ms: None,
        model: raw.model,
        tokens,
        thinking: value_to_text(raw.thinking),
        content: value_to_text(raw.content),
        tool_calls,
        truncated_fields: parse_truncated_fields(raw.truncated_fields),
    })
}

/// Parses complete newline-terminated JSONL records from `bytes`.
/// Returns `(parsed_steps, consumed_byte_count)` so incomplete trailing writes
/// on Windows are buffered until the next watcher tick.
pub fn parse_jsonl_chunk(bytes: &[u8]) -> (Vec<StepEvent>, usize) {
    let Some(last_newline) = bytes.iter().rposition(|&b| b == b'\n') else {
        return (Vec::new(), 0);
    };

    let consumed = last_newline + 1;
    let slice = &bytes[..consumed];
    let text = String::from_utf8_lossy(slice);

    let mut steps = Vec::new();
    for line in text.lines() {
        if let Some(step) = parse_transcript_line(line) {
            steps.push(step);
        }
    }

    (steps, consumed)
}

pub fn compute_step_durations(steps: &mut [StepEvent]) {
    for i in 1..steps.len() {
        if let (Some(prev), Some(curr)) = (steps[i - 1].timestamp_ms, steps[i].timestamp_ms) {
            if curr >= prev {
                steps[i].duration_ms = Some((curr - prev) as u64);
            }
        }
    }
}

fn find_conversation_id(text: &str) -> Option<String> {
    for marker in ["\"conversationId\":", "conversationId="] {
        if let Some(idx) = text.find(marker) {
            let rest = &text[idx + marker.len()..];
            let trimmed = rest.trim_start_matches(|c: char| c.is_whitespace() || c == '"');
            let id: String = trimmed
                .chars()
                .take_while(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
                .collect();
            if id.len() >= 8 {
                return Some(id);
            }
        }
    }
    None
}

pub fn extract_subagent_edges(parent_session_id: &str, steps: &[StepEvent]) -> Vec<SubagentEdge> {
    let mut edges = Vec::new();
    let mut seen = HashSet::new();

    for (idx, step) in steps.iter().enumerate() {
        for tc in &step.tool_calls {
            if tc.name != "invoke_subagent" {
                continue;
            }
            let role = tc
                .args
                .get("Role")
                .or_else(|| tc.args.get("role"))
                .and_then(Value::as_str)
                .map(str::to_string);
            let type_name = tc
                .args
                .get("TypeName")
                .or_else(|| tc.args.get("type_name"))
                .and_then(Value::as_str)
                .map(str::to_string);

            let child_id = steps
                .iter()
                .skip(idx + 1)
                .take(4)
                .filter_map(|next| next.content.as_deref().and_then(find_conversation_id))
                .next();

            if let Some(child_session_id) = child_id {
                let key = (step.step_index, child_session_id.clone());
                if seen.insert(key) {
                    edges.push(SubagentEdge {
                        parent_session_id: parent_session_id.to_string(),
                        child_session_id,
                        step_index: step.step_index,
                        role,
                        type_name,
                    });
                }
            }
        }
    }

    edges
}

pub fn classify_session_status(
    steps: &[StepEvent],
    last_activity_ms: i64,
    now_ms: i64,
) -> (SessionStatus, Option<String>) {
    let Some(last) = steps.last() else {
        return (SessionStatus::Idle, None);
    };

    let active_tool = steps
        .iter()
        .rev()
        .find_map(|s| s.tool_calls.last().map(|tc| tc.name.clone()));

    let status_upper = last.status.to_ascii_uppercase();
    if status_upper == "RUNNING" {
        return (SessionStatus::Running, active_tool);
    }
    if matches!(status_upper.as_str(), "FAILED" | "ERROR" | "CANCELED") {
        return (SessionStatus::Failed, active_tool);
    }

    let is_final_planner_reply = last.source.eq_ignore_ascii_case("MODEL")
        && last.step_type.eq_ignore_ascii_case("PLANNER_RESPONSE")
        && last.tool_calls.is_empty()
        && status_upper == "DONE";

    if is_final_planner_reply {
        return (SessionStatus::Done, None);
    }

    let age_ms = now_ms.saturating_sub(last_activity_ms);
    if age_ms <= RUNNING_WINDOW_MS {
        (SessionStatus::Running, active_tool)
    } else if age_ms <= WAITING_WINDOW_MS {
        (SessionStatus::Waiting, active_tool)
    } else {
        (SessionStatus::Done, None)
    }
}

pub fn read_full_step_line(path: &Path, target_step_index: u64) -> Result<Value, String> {
    let file = File::open(path)
        .map_err(|e| format!("Failed to open {}: {}", path.display(), e))?;
    let reader = BufReader::new(file);

    for (line_num, line_result) in reader.lines().enumerate() {
        let line = line_result.map_err(|e| format!("Read error at line {}: {}", line_num, e))?;
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        if let Ok(val) = serde_json::from_str::<Value>(trimmed) {
            let matches_step = val
                .get("step_index")
                .and_then(Value::as_u64)
                .map(|idx| idx == target_step_index)
                .unwrap_or(false);
            if matches_step {
                return Ok(val);
            }
        }
    }

    Err(format!(
        "step_index {} not found in {}",
        target_step_index,
        path.display()
    ))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    #[test]
    fn parses_complete_lines_and_buffers_partial_tail() {
        let fixture = concat!(
            "{\"step_index\":0,\"source\":\"USER_EXPLICIT\",\"type\":\"USER_INPUT\",\"status\":\"DONE\",\"created_at\":\"2026-12-08T10:00:00Z\",\"content\":\"hi\"}\n",
            "{\"step_index\":1,\"source\":\"MODEL\",\"type\":\"PLANNER_RESPONSE\",\"status\":\"DONE\",\"created_at\":\"2026-12-08T10:00:02Z\",\"model\":\"gemini-4\",\"input_tokens\":120,\"cache_read_tokens\":80,\"output_tokens\":40,\"tool_calls\":[{\"name\":\"read_file\",\"args\":{\"Path\":\"a.rs\"}}]}\n",
            "{\"step_index\":2,\"source\":\"MODEL\",\"type\":\"GENERIC\""
        );

        let (mut steps, consumed) = parse_jsonl_chunk(fixture.as_bytes());
        assert_eq!(steps.len(), 2);
        assert!(consumed < fixture.len());
        compute_step_durations(&mut steps);
        assert_eq!(steps[1].duration_ms, Some(2000));
        assert_eq!(steps[1].tokens.as_ref().unwrap().input_tokens, 120);
        assert_eq!(steps[1].tool_calls[0].name, "read_file");
    }

    #[test]
    fn parses_string_or_array_truncated_fields() {
        let s1 = parse_transcript_line(
            "{\"step_index\":1,\"source\":\"MODEL\",\"type\":\"GENERIC\",\"status\":\"DONE\",\"truncated_fields\":\"content\"}",
        )
        .unwrap();
        assert_eq!(s1.truncated_fields, vec!["content"]);

        let s2 = parse_transcript_line(
            "{\"step_index\":2,\"source\":\"MODEL\",\"type\":\"GENERIC\",\"status\":\"DONE\",\"truncated_fields\":[\"content\",\"thinking\"]}",
        )
        .unwrap();
        assert_eq!(s2.truncated_fields, vec!["content", "thinking"]);
    }

    #[test]
    fn extracts_subagent_edges_from_invoke_subagent() {
        let lines = concat!(
            "{\"step_index\":4,\"source\":\"MODEL\",\"type\":\"PLANNER_RESPONSE\",\"status\":\"DONE\",\"tool_calls\":[{\"name\":\"invoke_subagent\",\"args\":{\"Role\":\"Codebase Researcher\",\"TypeName\":\"research\"}}]}\n",
            "{\"step_index\":5,\"source\":\"MODEL\",\"type\":\"GENERIC\",\"status\":\"DONE\",\"content\":\"{\\\"conversationId\\\":\\\"abc12345-dead-beef\\\"}\"}\n"
        );
        let (steps, _) = parse_jsonl_chunk(lines.as_bytes());
        let edges = extract_subagent_edges("parent-1", &steps);
        assert_eq!(edges.len(), 1);
        assert_eq!(edges[0].child_session_id, "abc12345-dead-beef");
        assert_eq!(edges[0].role.as_deref(), Some("Codebase Researcher"));
    }

    #[test]
    fn classifies_hybrid_status_accurately() {
        let user_step = parse_transcript_line(
            "{\"step_index\":0,\"source\":\"USER_EXPLICIT\",\"type\":\"USER_INPUT\",\"status\":\"DONE\",\"content\":\"run\"}",
        )
        .unwrap();
        let now = 1_000_000;
        assert_eq!(
            classify_session_status(&[user_step.clone()], now - 10_000, now).0,
            SessionStatus::Running
        );
        assert_eq!(
            classify_session_status(&[user_step.clone()], now - 60_000, now).0,
            SessionStatus::Waiting
        );
        assert_eq!(
            classify_session_status(&[user_step], now - 200_000, now).0,
            SessionStatus::Done
        );

        let done_reply = parse_transcript_line(
            "{\"step_index\":1,\"source\":\"MODEL\",\"type\":\"PLANNER_RESPONSE\",\"status\":\"DONE\",\"content\":\"all set\"}",
        )
        .unwrap();
        assert_eq!(
            classify_session_status(&[done_reply], now - 1_000, now).0,
            SessionStatus::Done
        );
    }

    #[test]
    fn lazily_reads_target_step_from_full_transcript() {
        let tmp = std::env::temp_dir().join("apogee_test_full_transcript.jsonl");
        let mut f = File::create(&tmp).unwrap();
        writeln!(f, "{{\"step_index\":0,\"content\":\"small\"}}").unwrap();
        writeln!(f, "{{\"step_index\":7,\"content\":\"full_payload_data\"}}").unwrap();

        let val = read_full_step_line(&tmp, 7).unwrap();
        assert_eq!(val["content"], "full_payload_data");
        let _ = std::fs::remove_file(&tmp);
    }
}
