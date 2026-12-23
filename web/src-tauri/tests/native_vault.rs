#![cfg(windows)]

use std::fs;
use verafolio_lib::open_vault;

#[test]
fn native_vault_reopens_history_after_an_interrupted_upgrade() {
    let dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("target")
        .join(uuid::Uuid::new_v4().to_string());
    tauri::async_runtime::block_on(async {
        let current = dir.join("verafolio.db");
        let old = dir.join("openmind.db");
        let db = open_vault(&dir).await.unwrap();
        sqlx::query("CREATE TABLE history AS SELECT 42 AS revision")
            .execute(&db)
            .await
            .unwrap();
        db.close().await;
        fs::rename(&current, &old).unwrap();
        fs::write(&current, "other workspace").unwrap();
        assert!(open_vault(&dir).await.is_err());
        assert_eq!(fs::read_to_string(&current).unwrap(), "other workspace");
        fs::remove_file(current).unwrap();
        let db = open_vault(&dir).await.unwrap();
        let revision: i64 = sqlx::query_scalar("SELECT revision FROM history")
            .fetch_one(&db)
            .await
            .unwrap();
        assert_eq!(revision, 42);
        db.close().await;
        fs::remove_file(old).unwrap();
        fs::remove_dir(dir).unwrap();
    });
}
