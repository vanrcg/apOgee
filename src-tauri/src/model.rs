use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Surface {
    Cli,
    App,
    Ide,
    Unknown,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SessionStatus {
    Running,
    Waiting,
    Done,
    Failed,
    Idle,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TokenUsage {
    pub input_tokens: u64,
    pub cache_read_tokens: u64,
    pub output_tokens: u64,
}

impl TokenUsage {
    pub fn add_assign(&mut self, other: &TokenUsage) {
        self.input_tokens = self.input_tokens.saturating_add(other.input_tokens);
        self.cache_read_tokens = self.cache_read_tokens.saturating_add(other.cache_read_tokens);
        self.output_tokens = self.output_tokens.saturating_add(other.output_tokens);
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolCall {
    pub name: String,
    #[serde(default)]
    pub args: Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StepEvent {
    pub step_index: u64,
    pub source: String,
    pub step_type: String,
    pub status: String,
    pub created_at: Option<String>,
    pub timestamp_ms: Option<i64>,
    pub duration_ms: Option<u64>,
    pub model: Option<String>,
    pub tokens: Option<TokenUsage>,
    pub thinking: Option<String>,
    pub content: Option<String>,
    pub tool_calls: Vec<ToolCall>,
    pub truncated_fields: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SubagentEdge {
    pub parent_session_id: String,
    pub child_session_id: String,
    pub step_index: u64,
    pub role: Option<String>,
    pub type_name: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionSnapshot {
    pub id: String,
    pub surface: Surface,
    pub transcript_path: String,
    pub full_transcript_path: String,
    pub status: SessionStatus,
    pub last_activity_ms: i64,
    pub started_at_ms: Option<i64>,
    pub active_tool: Option<String>,
    pub model: Option<String>,
    pub total_tokens: TokenUsage,
    pub subagent_edges: Vec<SubagentEdge>,
    pub steps: Vec<StepEvent>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HudState {
    pub active_session_id: Option<String>,
    pub surface: Option<Surface>,
    pub status: SessionStatus,
    pub active_tool: Option<String>,
    pub subagent_count: usize,
    pub live_session_count: usize,
    pub elapsed_secs: u64,
    pub has_error: bool,
}

impl Default for HudState {
    fn default() -> Self {
        Self {
            active_session_id: None,
            surface: None,
            status: SessionStatus::Idle,
            active_tool: None,
            subagent_count: 0,
            live_session_count: 0,
            elapsed_secs: 0,
            has_error: false,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StepAppendedPayload {
    pub session_id: String,
    pub step: StepEvent,
}
