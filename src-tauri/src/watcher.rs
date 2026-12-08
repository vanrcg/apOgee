use std::path::PathBuf;
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

use chrono::Utc;
use notify::{EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use tauri::{AppHandle, Emitter};

use crate::model::StepAppendedPayload;
use crate::store::SessionStore;

const SURFACES: [&str; 3] = ["antigravity-cli", "antigravity", "antigravity-ide"];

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
        let changed = store_tick.refresh_statuses(now_ms);
        if !changed.is_empty() {
            for snapshot in changed {
                let _ = app_tick.emit("session:updated", &snapshot);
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

        for event_res in rx {
            let Ok(event) = event_res else {
                continue;
            };
            if !matches!(event.kind, EventKind::Create(_) | EventKind::Modify(_)) {
                continue;
            }

            let now_ms = Utc::now().timestamp_millis();
            for path in event.paths {
                let is_transcript = path
                    .file_name()
                    .and_then(|n| n.to_str())
                    .map(|n| n == "transcript.jsonl")
                    .unwrap_or(false);
                if !is_transcript {
                    continue;
                }

                if let Some(result) = store.ingest_transcript_path(&path, now_ms) {
                    let _ = app.emit("session:updated", &result.snapshot);
                    for step in result.appended_steps {
                        let _ = app.emit(
                            "step:appended",
                            &StepAppendedPayload {
                                session_id: result.snapshot.id.clone(),
                                step,
                            },
                        );
                    }
                    let _ = app.emit("hud:state", &store.hud_state(now_ms));
                }
            }
        }
    });
}
