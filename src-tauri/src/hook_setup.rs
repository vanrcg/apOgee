use std::fs;
use std::path::PathBuf;

use serde_json::{json, Value};

use crate::hook_server::HOOK_PORT;
use crate::model::HookPreview;

const HOOK_SCRIPT_NAME: &str = "apogee-hook.cmd";

fn gemini_paths() -> Result<(PathBuf, PathBuf), String> {
    let home = dirs::home_dir().ok_or_else(|| "Unable to resolve user home directory".to_string())?;
    let gemini_dir = home.join(".gemini");
    let settings_path = gemini_dir.join("settings.json");
    let hook_script_path = gemini_dir.join("hooks").join(HOOK_SCRIPT_NAME);
    Ok((settings_path, hook_script_path))
}

fn hook_script_content() -> String {
    format!(
        "@echo off\r\npowershell -NoProfile -WindowStyle Hidden -Command \"$raw = [Console]::In.ReadToEnd(); if (-not $raw) {{ $raw = '{{\\\"event\\\":\\\"BeforeTool\\\"}}' }}; try {{ Invoke-RestMethod -Uri 'http://127.0.0.1:{}/hook' -Method Post -ContentType 'application/json' -Body $raw -TimeoutSec 1 | Out-Null }} catch {{}}\"\r\nexit /b 0\r\n",
        HOOK_PORT
    )
}

fn entry_uses_apogee(entry: &Value) -> bool {
    entry
        .get("hooks")
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter().any(|h| {
                h.get("command")
                    .and_then(Value::as_str)
                    .map(|c| c.contains(HOOK_SCRIPT_NAME))
                    .unwrap_or(false)
            })
        })
        .unwrap_or(false)
}

pub fn has_apogee_hook(settings: &Value) -> bool {
    let Some(hooks) = settings.get("hooks").and_then(Value::as_object) else {
        return false;
    };
    ["BeforeTool", "AfterTool"].iter().any(|k| {
        hooks
            .get(*k)
            .and_then(Value::as_array)
            .map(|arr| arr.iter().any(entry_uses_apogee))
            .unwrap_or(false)
    })
}

pub fn merge_apogee_hook(settings: &Value, script_path: &str) -> Value {
    let mut root = settings.clone();
    if !root.is_object() {
        root = json!({});
    }
    let root_obj = root.as_object_mut().unwrap();
    let hooks_val = root_obj
        .entry("hooks")
        .or_insert_with(|| json!({}));
    if !hooks_val.is_object() {
        *hooks_val = json!({});
    }
    let hooks_obj = hooks_val.as_object_mut().unwrap();

    for event_key in ["BeforeTool", "AfterTool"] {
        let arr_val = hooks_obj
            .entry(event_key)
            .or_insert_with(|| json!([]));
        if !arr_val.is_array() {
            *arr_val = json!([]);
        }
        let arr = arr_val.as_array_mut().unwrap();
        if !arr.iter().any(entry_uses_apogee) {
            arr.push(json!({
                "matcher": ".*",
                "hooks": [
                    {
                        "type": "command",
                        "command": script_path
                    }
                ]
            }));
        }
    }

    root
}

pub fn remove_apogee_hook(settings: &Value) -> Value {
    let mut root = settings.clone();
    if let Some(hooks_obj) = root.get_mut("hooks").and_then(Value::as_object_mut) {
        for event_key in ["BeforeTool", "AfterTool"] {
            if let Some(arr) = hooks_obj.get_mut(event_key).and_then(Value::as_array_mut) {
                arr.retain(|entry| !entry_uses_apogee(entry));
            }
        }
    }
    root
}

fn read_settings(settings_path: &PathBuf) -> Result<Value, String> {
    if !settings_path.exists() {
        return Ok(json!({}));
    }
    let raw = fs::read_to_string(settings_path)
        .map_err(|e| format!("Failed reading {}: {}", settings_path.display(), e))?;
    serde_json::from_str(&raw)
        .map_err(|e| format!("Invalid JSON in {}: {}", settings_path.display(), e))
}

pub fn preview_hook_install() -> Result<HookPreview, String> {
    let (settings_path, hook_script_path) = gemini_paths()?;
    let current = read_settings(&settings_path)?;
    let installed = has_apogee_hook(&current) && hook_script_path.exists();
    let script_str = hook_script_path.to_string_lossy().to_string();

    let next = if installed {
        remove_apogee_hook(&current)
    } else {
        merge_apogee_hook(&current, &script_str)
    };

    Ok(HookPreview {
        installed,
        port: HOOK_PORT,
        settings_path: settings_path.to_string_lossy().to_string(),
        hook_script_path: script_str,
        before_json: serde_json::to_string_pretty(&current).unwrap_or_default(),
        after_json: serde_json::to_string_pretty(&next).unwrap_or_default(),
    })
}

pub fn install_hook() -> Result<HookPreview, String> {
    let (settings_path, hook_script_path) = gemini_paths()?;
    if let Some(parent) = hook_script_path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::write(&hook_script_path, hook_script_content()).map_err(|e| e.to_string())?;

    let current = read_settings(&settings_path)?;
    let updated = merge_apogee_hook(&current, &hook_script_path.to_string_lossy());
    let serialized = serde_json::to_string_pretty(&updated).map_err(|e| e.to_string())?;
    fs::write(&settings_path, serialized).map_err(|e| e.to_string())?;

    preview_hook_install()
}

pub fn uninstall_hook() -> Result<HookPreview, String> {
    let (settings_path, hook_script_path) = gemini_paths()?;
    if hook_script_path.exists() {
        let _ = fs::remove_file(&hook_script_path);
    }

    if settings_path.exists() {
        let current = read_settings(&settings_path)?;
        let updated = remove_apogee_hook(&current);
        let serialized = serde_json::to_string_pretty(&updated).map_err(|e| e.to_string())?;
        fs::write(&settings_path, serialized).map_err(|e| e.to_string())?;
    }

    preview_hook_install()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn merges_and_removes_apogee_hook_while_preserving_existing_rtk_hook() {
        let existing = json!({
            "hooks": {
                "BeforeTool": [
                    {
                        "matcher": "run_shell_command",
                        "hooks": [{ "type": "command", "command": "C:\\Users\\TUF\\.gemini\\hooks\\rtk-hook-gemini.sh" }]
                    }
                ]
            }
        });

        let merged = merge_apogee_hook(&existing, "C:\\Users\\TUF\\.gemini\\hooks\\apogee-hook.cmd");
        assert!(has_apogee_hook(&merged));
        assert_eq!(merged["hooks"]["BeforeTool"].as_array().unwrap().len(), 2);
        assert_eq!(merged["hooks"]["AfterTool"].as_array().unwrap().len(), 1);

        let cleaned = remove_apogee_hook(&merged);
        assert!(!has_apogee_hook(&cleaned));
        let before = cleaned["hooks"]["BeforeTool"].as_array().unwrap();
        assert_eq!(before.len(), 1);
        assert!(before[0]["hooks"][0]["command"]
            .as_str()
            .unwrap()
            .contains("rtk-hook-gemini.sh"));
    }
}
