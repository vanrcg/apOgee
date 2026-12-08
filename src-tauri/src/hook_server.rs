use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::thread;
use std::time::Duration;

use chrono::Utc;
use tauri::{AppHandle, Emitter};

use crate::model::HookEvent;
use crate::store::SessionStore;

pub const HOOK_PORT: u16 = 47821;

fn handle_client(mut stream: TcpStream, app: &AppHandle, store: &SessionStore) {
    let _ = stream.set_read_timeout(Some(Duration::from_millis(500)));
    let mut buf = [0u8; 16384];
    let Ok(n) = stream.read(&mut buf) else {
        return;
    };
    if n == 0 {
        return;
    }

    let req = String::from_utf8_lossy(&buf[..n]);
    let first_line = req.lines().next().unwrap_or("");

    if first_line.starts_with("GET /health") {
        let body = format!("{{\"status\":\"ok\",\"port\":{}}}", HOOK_PORT);
        let resp = format!(
            "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
            body.len(),
            body
        );
        let _ = stream.write_all(resp.as_bytes());
        return;
    }

    if first_line.starts_with("POST /hook") {
        if let Some((_, body)) = req.split_once("\r\n\r\n") {
            let trimmed = body.trim();
            if let Ok(event) = serde_json::from_str::<HookEvent>(trimmed) {
                let now_ms = Utc::now().timestamp_millis();
                store.apply_hook_event(event, now_ms);
                let _ = app.emit("hud:state", &store.hud_state(now_ms));
            }
        }
        let body = "{\"ok\":true}";
        let resp = format!(
            "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
            body.len(),
            body
        );
        let _ = stream.write_all(resp.as_bytes());
        return;
    }

    let resp = "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";
    let _ = stream.write_all(resp.as_bytes());
}

pub fn start_hook_server(app: AppHandle, store: SessionStore) {
    let addr = format!("127.0.0.1:{}", HOOK_PORT);
    let Ok(listener) = TcpListener::bind(&addr) else {
        store.set_hook_server_running(false);
        return;
    };

    store.set_hook_server_running(true);
    let _ = app.emit("hud:state", &store.hud_state(Utc::now().timestamp_millis()));

    thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            handle_client(stream, &app, &store);
        }
    });
}
