use sqlx::{SqlitePool, sqlite::SqliteConnectOptions};
use std::{io, path::Path};
use tauri::{AppHandle, Manager};
use tauri_plugin_sql::{DbInstances, DbPool};

#[cfg(windows)]
mod folders;

pub async fn open_vault(dir: &Path) -> Result<SqlitePool, io::Error> {
    std::fs::create_dir_all(dir)?;
    let current = dir.join("verafolio.db");
    let previous = dir.join("openmind.db");
    let path = match (previous.try_exists()?, current.try_exists()?) {
        (true, true) => {
            return Err(io::Error::other(
                "发现多个资料库，请先分别备份。 Multiple databases found. Back up both before retrying.",
            ));
        }
        (true, false) => previous,
        _ => current,
    };
    let options = SqliteConnectOptions::new()
        .filename(path)
        .create_if_missing(true);
    SqlitePool::connect_with(options)
        .await
        .map_err(io::Error::other)
}

// Keep the plugin restricted to this pool. The WebView cannot request arbitrary paths.
#[tauri::command]
async fn connect_vault(app: AppHandle) -> Result<(), String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    let pool = open_vault(&dir).await.map_err(|e| e.to_string())?;
    app.state::<DbInstances>()
        .0
        .write()
        .await
        .insert("sqlite:verafolio.db".into(), DbPool::Sqlite(pool));
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_sql::Builder::default().build());
    builder
        .invoke_handler(tauri::generate_handler![
            connect_vault,
            #[cfg(windows)]
            folders::folder_link,
            #[cfg(windows)]
            folders::folder_scan,
            #[cfg(windows)]
            folders::folder_file,
        ])
        .run(tauri::generate_context!())
        .expect("failed to launch VeraFolio");
}
