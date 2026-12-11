use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::model::ProfileTag;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ExecutionMode {
    Direct,
    Hybrid,
    Pipeline,
}

impl Default for ExecutionMode {
    fn default() -> Self {
        Self::Hybrid
    }
}

impl ExecutionMode {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Direct => "direct",
            Self::Hybrid => "hybrid",
            Self::Pipeline => "pipeline",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ConfigScope {
    Global,
    Workspace,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DesignSystemPack {
    pub slug: String,
    pub name: String,
    pub path: String,
    pub preview: String,
    pub bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConfiguratorState {
    pub execution_mode: ExecutionMode,
    pub active_design_system: Option<String>,
    pub hud_pill_enabled: bool,
    pub last_workspace_path: Option<String>,
    pub design_systems: Vec<DesignSystemPack>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PersistedConfig {
    #[serde(default)]
    execution_mode: ExecutionMode,
    #[serde(default)]
    active_design_system: Option<String>,
    #[serde(default = "default_true")]
    hud_pill_enabled: bool,
    #[serde(default)]
    last_workspace_path: Option<String>,
}

fn default_true() -> bool {
    true
}

impl Default for PersistedConfig {
    fn default() -> Self {
        Self {
            execution_mode: ExecutionMode::Hybrid,
            active_design_system: None,
            hud_pill_enabled: true,
            last_workspace_path: None,
        }
    }
}

fn gemini_config_root() -> Result<PathBuf, String> {
    let home =
        dirs::home_dir().ok_or_else(|| "Unable to resolve user home directory".to_string())?;
    Ok(home.join(".gemini").join("config"))
}

fn config_file_path(root: &Path) -> PathBuf {
    root.join("apogee-config.json")
}

fn telemetry_tags_path(root: &Path) -> PathBuf {
    root.join("apogee-telemetry-tags.json")
}

fn design_systems_dir(root: &Path) -> PathBuf {
    root.join("design-systems")
}

fn target_paths(
    root: &Path,
    scope: ConfigScope,
    workspace_path: Option<&str>,
) -> Result<(PathBuf, PathBuf), String> {
    match scope {
        ConfigScope::Global => {
            let gemini_home = root
                .parent()
                .ok_or_else(|| "Unable to resolve ~/.gemini directory".to_string())?;
            Ok((gemini_home.join("GEMINI.md"), root.join("rules")))
        }
        ConfigScope::Workspace => {
            let ws = workspace_path
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .ok_or_else(|| "Workspace path is required for workspace scope".to_string())?;
            let ws_path = PathBuf::from(ws);
            if !ws_path.exists() {
                return Err(format!("Workspace path does not exist: {}", ws));
            }
            Ok((
                ws_path.join("GEMINI.md"),
                ws_path.join(".agents").join("rules"),
            ))
        }
    }
}

const APOGEE_BLOCK_START: &str = "<!-- apogee:config:start -->";
const APOGEE_BLOCK_END: &str = "<!-- apogee:config:end -->";

fn upsert_gemini_md_block(gemini_md: &Path, mode: ExecutionMode, design_md: Option<(&str, &str)>) -> Result<(), String> {
    let existing = fs::read_to_string(gemini_md).unwrap_or_default();
    let stripped = match (existing.find(APOGEE_BLOCK_START), existing.find(APOGEE_BLOCK_END)) {
        (Some(start), Some(end)) if end >= start => {
            let before = existing[..start].trim_end();
            let after = existing[end + APOGEE_BLOCK_END.len()..].trim_start();
            match (before.is_empty(), after.is_empty()) {
                (true, true) => String::new(),
                (false, true) => format!("{before}\n"),
                (true, false) => format!("{after}\n"),
                (false, false) => format!("{before}\n\n{after}\n"),
            }
        }
        _ => existing,
    };

    let mut section = String::new();
    section.push_str(APOGEE_BLOCK_START);
    section.push('\n');
    section.push_str(render_mode_body(mode));
    if let Some((slug, body)) = design_md {
        section.push_str(&format!(
            "\n# Active Design System: {} (Managed by apOgee)\n\n{}\n",
            title_from_slug(slug),
            body.trim()
        ));
    }
    section.push_str(APOGEE_BLOCK_END);

    let next = if stripped.trim().is_empty() {
        format!("{section}\n")
    } else {
        format!("{}\n\n{section}\n", stripped.trim_end())
    };
    if let Some(parent) = gemini_md.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create GEMINI.md parent dir: {e}"))?;
    }
    fs::write(gemini_md, next).map_err(|e| format!("Failed to write GEMINI.md: {e}"))
}

fn load_persisted(root: &Path) -> PersistedConfig {
    let path = config_file_path(root);
    fs::read_to_string(path)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default()
}

fn save_persisted(root: &Path, cfg: &PersistedConfig) -> Result<(), String> {
    fs::create_dir_all(root).map_err(|e| format!("Failed to create config dir: {e}"))?;
    let json = serde_json::to_string_pretty(cfg)
        .map_err(|e| format!("Failed to serialize config: {e}"))?;
    fs::write(config_file_path(root), json)
        .map_err(|e| format!("Failed to write apogee-config.json: {e}"))
}

fn render_mode_body(mode: ExecutionMode) -> &'static str {
    match mode {
        ExecutionMode::Direct => {
            "# Active Execution Mode: Direct Implementation (Managed by apOgee)\n\n\
            - Execute all tasks directly on the main thread with **0 subagents**.\n\
            - Skip multi-agent orchestration (`autonomous-pipeline`, `dispatching-parallel-agents`, `brainstorming`).\n\
            - Prefer minimal, direct edits and fast verification.\n"
        }
        ExecutionMode::Hybrid => {
            "# Active Execution Mode: Adaptive Hybrid (Managed by apOgee)\n\n\
            - Fast-path (`<= 2` files, deterministic edits) on the main thread with 0 subagents.\n\
            - Escalate `>= 3`-file features or multi-subsystem work to `autonomous-pipeline`.\n"
        }
        ExecutionMode::Pipeline => {
            "# Active Execution Mode: Agentic Pipeline (Managed by apOgee)\n\n\
            - Always route implementation through `autonomous-pipeline` (Investigator -> Builder -> Reviewer).\n\
            - Require plan/review artifacts and verification gates before completion.\n"
        }
    }
}

fn render_mode_markdown(mode: ExecutionMode) -> String {
    format!("---\ntrigger: always_on\n---\n\n{}", render_mode_body(mode))
}

pub fn sanitize_slug(raw: &str) -> String {
    let stem = raw
        .trim()
        .strip_suffix(".md")
        .or_else(|| raw.trim().strip_suffix(".MD"))
        .unwrap_or(raw.trim());
    let mut out = String::with_capacity(stem.len());
    let mut prev_dash = false;
    for ch in stem.chars() {
        if ch.is_ascii_alphanumeric() {
            out.push(ch.to_ascii_lowercase());
            prev_dash = false;
        } else if !prev_dash && !out.is_empty() {
            out.push('-');
            prev_dash = true;
        }
    }
    while out.ends_with('-') {
        out.pop();
    }
    if out.is_empty() {
        "custom-design".to_string()
    } else {
        out
    }
}

fn title_from_slug(slug: &str) -> String {
    slug.split('-')
        .filter(|s| !s.is_empty())
        .map(|part| {
            let mut chars = part.chars();
            match chars.next() {
                Some(first) => format!("{}{}", first.to_ascii_uppercase(), chars.as_str()),
                None => String::new(),
            }
        })
        .collect::<Vec<_>>()
        .join(" ")
}

fn find_pack_markdown(pack_dir: &Path) -> Option<PathBuf> {
    let preferred = pack_dir.join("design.md");
    if preferred.is_file() {
        return Some(preferred);
    }
    let entries = fs::read_dir(pack_dir).ok()?;
    for entry in entries.flatten() {
        let p = entry.path();
        if p.is_file() && p.extension().and_then(|e| e.to_str()).map(|e| e.eq_ignore_ascii_case("md")).unwrap_or(false) {
            return Some(p);
        }
    }
    None
}

fn list_packs_in(root: &Path) -> Vec<DesignSystemPack> {
    let dir = design_systems_dir(root);
    let Ok(entries) = fs::read_dir(&dir) else {
        return Vec::new();
    };

    let mut packs = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_dir() {
            continue;
        }
        let Some(slug) = path.file_name().and_then(|n| n.to_str()).map(str::to_string) else {
            continue;
        };
        let Some(md_path) = find_pack_markdown(&path) else {
            continue;
        };
        let Ok(content) = fs::read_to_string(&md_path) else {
            continue;
        };
        let bytes = fs::metadata(&md_path).map(|m| m.len()).unwrap_or(0);
        let preview = content
            .lines()
            .map(str::trim)
            .find(|l| !l.is_empty())
            .unwrap_or("")
            .chars()
            .take(120)
            .collect::<String>();
        packs.push(DesignSystemPack {
            name: title_from_slug(&slug),
            slug,
            path: md_path.to_string_lossy().to_string(),
            preview,
            bytes,
        });
    }
    packs.sort_by(|a, b| a.name.cmp(&b.name));
    packs
}

fn state_in(root: &Path) -> ConfiguratorState {
    let cfg = load_persisted(root);
    ConfiguratorState {
        execution_mode: cfg.execution_mode,
        active_design_system: cfg.active_design_system,
        hud_pill_enabled: cfg.hud_pill_enabled,
        last_workspace_path: cfg.last_workspace_path,
        design_systems: list_packs_in(root),
    }
}

fn load_active_design_content(root: &Path, slug: Option<&str>) -> Result<Option<(String, String)>, String> {
    let Some(s) = slug.map(str::trim).filter(|s| !s.is_empty()) else {
        return Ok(None);
    };
    let pack_dir = design_systems_dir(root).join(s);
    let md_path = find_pack_markdown(&pack_dir)
        .ok_or_else(|| format!("Design system pack '{}' not found", s))?;
    let content = fs::read_to_string(&md_path)
        .map_err(|e| format!("Failed to read design system '{}': {e}", s))?;
    Ok(Some((s.to_string(), content)))
}

fn set_mode_in(
    root: &Path,
    scope: ConfigScope,
    workspace_path: Option<&str>,
    mode: ExecutionMode,
) -> Result<ConfiguratorState, String> {
    let (gemini_md, rules_dir) = target_paths(root, scope, workspace_path)?;
    fs::create_dir_all(&rules_dir).map_err(|e| format!("Failed to create rules dir: {e}"))?;
    fs::write(rules_dir.join("active_mode.md"), render_mode_markdown(mode))
        .map_err(|e| format!("Failed to write active_mode.md: {e}"))?;

    let mut cfg = load_persisted(root);
    cfg.execution_mode = mode;
    if let Some(ws) = workspace_path.map(str::trim).filter(|s| !s.is_empty()) {
        cfg.last_workspace_path = Some(ws.to_string());
    }
    let active_ds = load_active_design_content(root, cfg.active_design_system.as_deref()).ok().flatten();
    upsert_gemini_md_block(
        &gemini_md,
        mode,
        active_ds.as_ref().map(|(s, c)| (s.as_str(), c.as_str())),
    )?;
    save_persisted(root, &cfg)?;
    Ok(state_in(root))
}

fn import_pack_in(root: &Path, file_name: &str, content: &str) -> Result<ConfiguratorState, String> {
    if content.trim().is_empty() {
        return Err("Cannot import an empty markdown file".to_string());
    }
    let slug = sanitize_slug(file_name);
    let pack_dir = design_systems_dir(root).join(&slug);
    fs::create_dir_all(&pack_dir).map_err(|e| format!("Failed to create pack dir: {e}"))?;
    fs::write(pack_dir.join("design.md"), content)
        .map_err(|e| format!("Failed to write design.md: {e}"))?;
    Ok(state_in(root))
}

fn activate_design_system_in(
    root: &Path,
    scope: ConfigScope,
    workspace_path: Option<&str>,
    slug: Option<&str>,
) -> Result<ConfiguratorState, String> {
    let (gemini_md, rules_dir) = target_paths(root, scope, workspace_path)?;
    let target_file = rules_dir.join("active_design_system.md");

    let active_ds = load_active_design_content(root, slug)?;
    if let Some((ref s, ref content)) = active_ds {
        fs::create_dir_all(&rules_dir).map_err(|e| format!("Failed to create rules dir: {e}"))?;
        let wrapped = format!(
            "---\ntrigger: always_on\n---\n\n<!-- apogee:design-system:{} -->\n# Active Design System: {} (Managed by apOgee)\n\n{}",
            s,
            title_from_slug(s),
            content
        );
        fs::write(&target_file, wrapped)
            .map_err(|e| format!("Failed to write active_design_system.md: {e}"))?;
    } else if target_file.exists() {
        fs::remove_file(&target_file)
            .map_err(|e| format!("Failed to clear active_design_system.md: {e}"))?;
    }

    let mut cfg = load_persisted(root);
    cfg.active_design_system = active_ds.as_ref().map(|(s, _)| s.clone());
    if let Some(ws) = workspace_path.map(str::trim).filter(|s| !s.is_empty()) {
        cfg.last_workspace_path = Some(ws.to_string());
    }
    upsert_gemini_md_block(
        &gemini_md,
        cfg.execution_mode,
        active_ds.as_ref().map(|(s, c)| (s.as_str(), c.as_str())),
    )?;
    save_persisted(root, &cfg)?;
    Ok(state_in(root))
}

pub fn get_configurator_state() -> Result<ConfiguratorState, String> {
    let root = gemini_config_root()?;
    Ok(state_in(&root))
}

pub fn set_execution_mode(
    scope: ConfigScope,
    workspace_path: Option<String>,
    mode: ExecutionMode,
) -> Result<ConfiguratorState, String> {
    let root = gemini_config_root()?;
    set_mode_in(&root, scope, workspace_path.as_deref(), mode)
}

pub fn import_design_system_md(
    file_name: String,
    content: String,
) -> Result<ConfiguratorState, String> {
    let root = gemini_config_root()?;
    import_pack_in(&root, &file_name, &content)
}

pub fn set_active_design_system(
    scope: ConfigScope,
    workspace_path: Option<String>,
    slug: Option<String>,
) -> Result<ConfiguratorState, String> {
    let root = gemini_config_root()?;
    activate_design_system_in(&root, scope, workspace_path.as_deref(), slug.as_deref())
}

pub fn set_hud_pill_enabled(enabled: bool) -> Result<ConfiguratorState, String> {
    let root = gemini_config_root()?;
    let mut cfg = load_persisted(&root);
    cfg.hud_pill_enabled = enabled;
    save_persisted(&root, &cfg)?;
    Ok(state_in(&root))
}

pub fn is_hud_pill_enabled() -> bool {
    gemini_config_root()
        .map(|root| load_persisted(&root).hud_pill_enabled)
        .unwrap_or(true)
}

fn load_tag_map(root: &Path) -> HashMap<String, ProfileTag> {
    let path = telemetry_tags_path(root);
    fs::read_to_string(path)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default()
}

fn save_tag_map(root: &Path, map: &HashMap<String, ProfileTag>) -> Result<(), String> {
    fs::create_dir_all(root).map_err(|e| format!("Failed to create config dir: {e}"))?;
    let json = serde_json::to_string_pretty(map)
        .map_err(|e| format!("Failed to serialize telemetry tags: {e}"))?;
    fs::write(telemetry_tags_path(root), json)
        .map_err(|e| format!("Failed to write apogee-telemetry-tags.json: {e}"))
}

pub fn get_or_tag_session_profile(session_id: &str) -> Option<ProfileTag> {
    let root = gemini_config_root().ok()?;
    let mut map = load_tag_map(&root);
    if let Some(existing) = map.get(session_id) {
        return Some(existing.clone());
    }
    let cfg = load_persisted(&root);
    let tag = ProfileTag {
        execution_mode: cfg.execution_mode.as_str().to_string(),
        design_system: cfg.active_design_system,
    };
    map.insert(session_id.to_string(), tag.clone());
    let _ = save_tag_map(&root, &map);
    Some(tag)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_root(name: &str) -> PathBuf {
        let base = std::env::temp_dir().join(format!(
            "apogee-cfg-test-{}-{}",
            name,
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&base);
        let config_root = base.join("config");
        fs::create_dir_all(&config_root).unwrap();
        config_root
    }

    #[test]
    fn mode_switch_writes_active_mode_without_touching_other_rules() {
        let root = temp_root("mode");
        let gemini_md = root.parent().unwrap().join("GEMINI.md");
        fs::write(&gemini_md, "# Existing User Rules\n- Keep me\n").unwrap();

        let rules = root.join("rules");
        fs::create_dir_all(&rules).unwrap();
        fs::write(rules.join("adaptive_hybrid.md"), "user rule").unwrap();

        let state = set_mode_in(&root, ConfigScope::Global, None, ExecutionMode::Direct).unwrap();
        assert_eq!(state.execution_mode, ExecutionMode::Direct);
        assert_eq!(fs::read_to_string(rules.join("adaptive_hybrid.md")).unwrap(), "user rule");

        let active_mode = fs::read_to_string(rules.join("active_mode.md")).unwrap();
        assert!(active_mode.contains("trigger: always_on"));
        assert!(active_mode.contains("Direct Implementation"));

        let updated_gemini = fs::read_to_string(&gemini_md).unwrap();
        assert!(updated_gemini.contains("# Existing User Rules"));
        assert!(updated_gemini.contains("Direct Implementation"));

        let _ = fs::remove_dir_all(root.parent().unwrap());
    }

    #[test]
    fn import_and_activate_design_system_pack() {
        let root = temp_root("ds");
        let state = import_pack_in(&root, "Swiss Brutalist.md", "# Tokens\n- sharp borders\n").unwrap();
        assert_eq!(state.design_systems.len(), 1);
        assert_eq!(state.design_systems[0].slug, "swiss-brutalist");

        let state = activate_design_system_in(
            &root,
            ConfigScope::Global,
            None,
            Some("swiss-brutalist"),
        )
        .unwrap();
        assert_eq!(state.active_design_system.as_deref(), Some("swiss-brutalist"));
        let active_md = fs::read_to_string(root.join("rules").join("active_design_system.md")).unwrap();
        assert!(active_md.contains("trigger: always_on"));
        assert!(active_md.contains("Swiss Brutalist"));

        let gemini_md = fs::read_to_string(root.parent().unwrap().join("GEMINI.md")).unwrap();
        assert!(gemini_md.contains("Swiss Brutalist"));

        let cleared = activate_design_system_in(&root, ConfigScope::Global, None, None).unwrap();
        assert!(cleared.active_design_system.is_none());
        assert!(!root.join("rules").join("active_design_system.md").exists());

        let _ = fs::remove_dir_all(root.parent().unwrap());
    }
}
