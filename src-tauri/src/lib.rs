mod configurator;
mod hook_server;
mod hook_setup;
mod model;
mod parser;
mod store;
mod watcher;

use std::path::Path;
use std::process::Command;

use chrono::Utc;
use serde_json::Value;
use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, LogicalSize, Manager, Size, State, WindowEvent,
};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

use crate::configurator::{ConfigScope, ConfiguratorState, ExecutionMode};
use crate::model::{HookEvent, HookPreview, HudState, SessionSnapshot};
use crate::store::SessionStore;

#[tauri::command]
fn open_main_window(app: AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("main") {
        window.show().map_err(|e| e.to_string())?;
        window.unminimize().map_err(|e| e.to_string())?;
        window.set_focus().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn set_hud_expanded(app: AppHandle, expanded: bool) -> Result<(), String> {
    if let Some(hud) = app.get_webview_window("hud") {
        let size = if expanded {
            LogicalSize::new(340.0, 108.0)
        } else {
            LogicalSize::new(250.0, 42.0)
        };
        hud.set_size(Size::Logical(size))
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn get_live_sessions(store: State<'_, SessionStore>) -> Vec<SessionSnapshot> {
    store.list_snapshots()
}

#[tauri::command]
fn get_hud_state(store: State<'_, SessionStore>) -> HudState {
    store.hud_state(Utc::now().timestamp_millis())
}

#[tauri::command]
fn read_full_step(
    store: State<'_, SessionStore>,
    session_id: String,
    step_index: u64,
) -> Result<Value, String> {
    store.read_full_step(&session_id, step_index)
}

#[tauri::command]
fn close_session(app: AppHandle, store: State<'_, SessionStore>, session_id: String) -> bool {
    let removed = store.close_session(&session_id);
    if removed {
        let _ = app.emit("session:removed", &session_id);
        let _ = app.emit("hud:state", &store.hud_state(Utc::now().timestamp_millis()));
    }
    removed
}

#[tauri::command]
fn preview_hook_install() -> Result<HookPreview, String> {
    hook_setup::preview_hook_install()
}

#[tauri::command]
fn install_hook() -> Result<HookPreview, String> {
    hook_setup::install_hook()
}

#[tauri::command]
fn uninstall_hook() -> Result<HookPreview, String> {
    hook_setup::uninstall_hook()
}

#[tauri::command]
fn send_test_hook_ping(app: AppHandle, store: State<'_, SessionStore>) -> HudState {
    let now_ms = Utc::now().timestamp_millis();
    store.apply_hook_event(
        HookEvent {
            event: "BeforeTool".to_string(),
            tool_name: Some("hook_ping".to_string()),
            session_id: None,
        },
        now_ms,
    );
    let next = store.hud_state(now_ms);
    let _ = app.emit("hud:state", &next);
    next
}

#[tauri::command]
fn get_configurator_state() -> Result<ConfiguratorState, String> {
    configurator::get_configurator_state()
}

#[tauri::command]
fn set_execution_mode(
    scope: ConfigScope,
    workspace_path: Option<String>,
    mode: ExecutionMode,
) -> Result<ConfiguratorState, String> {
    configurator::set_execution_mode(scope, workspace_path, mode)
}

#[tauri::command]
fn import_design_system_md(
    file_name: String,
    content: String,
) -> Result<ConfiguratorState, String> {
    configurator::import_design_system_md(file_name, content)
}

#[tauri::command]
fn set_active_design_system(
    scope: ConfigScope,
    workspace_path: Option<String>,
    slug: Option<String>,
) -> Result<ConfiguratorState, String> {
    configurator::set_active_design_system(scope, workspace_path, slug)
}

#[tauri::command]
fn set_hud_enabled(app: AppHandle, enabled: bool) -> Result<ConfiguratorState, String> {
    if let Some(hud) = app.get_webview_window("hud") {
        if enabled {
            let _ = hud.show();
        } else {
            let _ = hud.hide();
        }
    }
    configurator::set_hud_pill_enabled(enabled)
}

#[tauri::command]
fn open_file_in_editor(path: String) -> Result<(), String> {
    let target = Path::new(&path);
    if !target.exists() {
        return Err(format!("File not found: {}", path));
    }

    #[cfg(target_os = "windows")]
    {
        let code_ok = Command::new("cmd")
            .args(["/C", "code", &path])
            .status()
            .map(|s| s.success())
            .unwrap_or(false);

        if code_ok {
            return Ok(());
        }

        Command::new("cmd")
            .args(["/C", "start", "", &path])
            .spawn()
            .map_err(|e| format!("Failed to open file: {}", e))?;
        return Ok(());
    }

    #[cfg(not(target_os = "windows"))]
    {
        Command::new("code")
            .arg(&path)
            .spawn()
            .map_err(|e| format!("Failed to open file: {}", e))?;
        Ok(())
    }
}

fn toggle_hud_window(app: &AppHandle) {
    if let Some(hud) = app.get_webview_window("hud") {
        if hud.is_visible().unwrap_or(false) {
            let _ = hud.hide();
        } else {
            let _ = hud.show();
        }
    }
}

fn setup_tray(app: &tauri::App) -> tauri::Result<()> {
    let open_item = MenuItem::with_id(app, "open", "Open Visualizer", true, None::<&str>)?;
    let toggle_hud_item = MenuItem::with_id(
        app,
        "toggle_hud",
        "Toggle HUD Pill (Ctrl+Shift+O)",
        true,
        None::<&str>,
    )?;
    let autostart_enabled = app.autolaunch().is_enabled().unwrap_or(false);
    let autostart_item = CheckMenuItem::with_id(
        app,
        "autostart",
        "Start with Windows",
        true,
        autostart_enabled,
        None::<&str>,
    )?;
    let quit_item = MenuItem::with_id(app, "quit", "Quit // apOgee", true, None::<&str>)?;
    let menu = Menu::with_items(
        app,
        &[&open_item, &toggle_hud_item, &autostart_item, &quit_item],
    )?;

    let autostart_handle = autostart_item.clone();
    let mut builder = TrayIconBuilder::new()
        .menu(&menu)
        .tooltip("// apOgee — AGY Agent Visualizer")
        .on_menu_event(move |app, event| match event.id.as_ref() {
            "open" => {
                let _ = open_main_window(app.clone());
            }
            "toggle_hud" => toggle_hud_window(app),
            "autostart" => {
                let manager = app.autolaunch();
                let currently_enabled = manager.is_enabled().unwrap_or(false);
                if currently_enabled {
                    let _ = manager.disable();
                    let _ = autostart_handle.set_checked(false);
                } else {
                    let _ = manager.enable();
                    let _ = autostart_handle.set_checked(true);
                }
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let _ = open_main_window(tray.app_handle().clone());
            }
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    builder.build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let store = SessionStore::default();

    tauri::Builder::default()
        .manage(store.clone())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        toggle_hud_window(app);
                    }
                })
                .build(),
        )
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            open_main_window,
            set_hud_expanded,
            get_live_sessions,
            get_hud_state,
            read_full_step,
            close_session,
            preview_hook_install,
            install_hook,
            uninstall_hook,
            send_test_hook_ping,
            open_file_in_editor,
            get_configurator_state,
            set_execution_mode,
            import_design_system_md,
            set_active_design_system,
            set_hud_enabled
        ])
        .setup(move |app| {
            setup_tray(app)?;
            if !configurator::is_hud_pill_enabled() {
                if let Some(hud) = app.get_webview_window("hud") {
                    let _ = hud.hide();
                }
            }
            let shortcut = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::KeyO);
            let _ = app.global_shortcut().register(shortcut);
            hook_server::start_hook_server(app.handle().clone(), store.clone());
            watcher::start_watcher(app.handle().clone(), store.clone());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running // apOgee");
}
