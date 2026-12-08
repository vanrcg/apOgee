mod model;
mod parser;
mod store;
mod watcher;

use chrono::Utc;
use serde_json::Value;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, State,
};

use crate::model::{HudState, SessionSnapshot};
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
    let toggle_hud_item =
        MenuItem::with_id(app, "toggle_hud", "Toggle HUD Pill", true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, "quit", "Quit // apOgee", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open_item, &toggle_hud_item, &quit_item])?;

    let mut builder = TrayIconBuilder::new()
        .menu(&menu)
        .tooltip("// apOgee — AGY Agent Visualizer")
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => {
                let _ = open_main_window(app.clone());
            }
            "toggle_hud" => toggle_hud_window(app),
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
        .invoke_handler(tauri::generate_handler![
            open_main_window,
            get_live_sessions,
            get_hud_state,
            read_full_step
        ])
        .setup(move |app| {
            setup_tray(app)?;
            watcher::start_watcher(app.handle().clone(), store.clone());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running // apOgee");
}
