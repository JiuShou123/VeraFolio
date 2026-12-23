#[cfg(windows)]
mod folders;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_sql::Builder::default().build());
    #[cfg(windows)]
    let builder = builder.invoke_handler(tauri::generate_handler![
        folders::folder_link,
        folders::folder_scan,
        folders::folder_file,
    ]);
    builder
        .run(tauri::generate_context!())
        .expect("failed to launch VeraFolio");
}
