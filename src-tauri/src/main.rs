// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

// Everything this app does now happens in the frontend: the image pipeline and
// the RAW converter run as WebAssembly (src/lib/pipeline), and persistence is
// in IndexedDB. Tauri is left as a shell for native file access, file dialogs
// and window management, and defines no commands of its own. The one thing added
// here is asking macOS not to slow the app down while its window is hidden
// (`foreground_priority.rs`).

#[cfg(target_os = "macos")]
mod foreground_priority;

use tauri::Manager;

fn main() {
    let builder = tauri::Builder::default();

    #[cfg(feature = "e2e-driver")]
    let builder = builder.plugin(tauri_plugin_wdio_webdriver::init());

    #[cfg(target_os = "macos")]
    let builder = {
        foreground_priority::keep_app_awake();
        builder.on_page_load(|webview, payload| {
            foreground_priority::keep_page_awake(webview, payload.event());
        })
    };

    builder
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_fs::init())
        // Remembers what was picked or dropped, so a saved output folder still
        // opens after a restart. Has to come after the fs plugin.
        .plugin(tauri_plugin_persisted_scope::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let window = app.get_webview_window("main").unwrap();
            window.show().unwrap();
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
