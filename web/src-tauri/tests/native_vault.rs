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
        assert_eq!(
            open_vault(&dir).await.unwrap_err().code(),
            "multiple_databases"
        );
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

#[test]
fn native_vault_replaces_stroke_trigger_on_reopen() {
    let dir = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    tauri::async_runtime::block_on(async {
        let db = open_vault(&dir).await.unwrap();
        sqlx::raw_sql(
            "CREATE TABLE strokes(body TEXT NOT NULL);
             CREATE VIEW stroke_commit(data) AS SELECT NULL WHERE 0;
             CREATE TRIGGER commit_strokes INSTEAD OF INSERT ON stroke_commit
             BEGIN INSERT INTO strokes VALUES ('old'); END;",
        )
        .execute(&db)
        .await
        .unwrap();
        db.close().await;

        let db = open_vault(&dir).await.unwrap();
        sqlx::query("DROP TRIGGER IF EXISTS commit_strokes")
            .execute(&db)
            .await
            .unwrap();
        sqlx::query(
            "CREATE TRIGGER commit_strokes INSTEAD OF INSERT ON stroke_commit
             BEGIN INSERT INTO strokes VALUES (NEW.data); END",
        )
        .execute(&db)
        .await
        .unwrap();
        sqlx::query("INSERT INTO stroke_commit VALUES (?)")
            .bind("[[3,4],[5,6]]")
            .execute(&db)
            .await
            .unwrap();
        let body: String = sqlx::query_scalar("SELECT body FROM strokes")
            .fetch_one(&db)
            .await
            .unwrap();
        assert_eq!(body, "[[3,4],[5,6]]");
        assert_eq!(db.options().get_max_connections(), 1);
        db.close().await;
        fs::remove_dir_all(dir).unwrap();
    });
}

const ABC: &str = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";

#[test]
fn native_vault_migrates_inline_blobs_and_reopens_raw_bytes() {
    let dir = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    tauri::async_runtime::block_on(async {
        let db = open_vault(&dir).await.unwrap();
        sqlx::query(
            "CREATE TABLE IF NOT EXISTS sync_blobs (hash TEXT PRIMARY KEY, data TEXT NOT NULL)",
        )
        .execute(&db)
        .await
        .unwrap();
        sqlx::query("INSERT INTO sync_blobs VALUES (?, 'YWJj')")
            .bind(ABC)
            .execute(&db)
            .await
            .unwrap();
        db.close().await;
        let db = open_vault(&dir).await.unwrap();
        assert_eq!(fs::read(dir.join("blobs").join(ABC)).unwrap(), b"abc");
        db.close().await;
        fs::remove_dir_all(dir).unwrap();
    });
}

#[test]
fn native_vault_commits_and_checks_only_indexed_content_addresses() {
    use verafolio_lib::blobs::{commit, read};
    let dir = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    tauri::async_runtime::block_on(async {
        let db = open_vault(&dir).await.unwrap();
        sqlx::query("CREATE TABLE sync_commit (data TEXT NOT NULL)")
            .execute(&db)
            .await
            .unwrap();
        let batch =
            |hash: &str, body: &str| serde_json::json!({"blobs":{(hash):body},"purge":false});
        assert!(commit(&db, batch("../bad", "YWJj")).await.is_err());
        assert!(commit(&db, batch(ABC, "YWJk")).await.is_err());
        assert!(!dir.join("bad").exists());
        assert!(read(&db, "../bad").await.is_err());
        commit(&db, batch(ABC, "YWJj")).await.unwrap();
        commit(&db, batch(ABC, "YWJj")).await.unwrap();
        assert_eq!(read(&db, ABC).await.unwrap(), "YWJj");
        assert_eq!(fs::read_dir(dir.join("blobs")).unwrap().count(), 1);
        fs::write(dir.join("blobs").join(ABC), b"corrupt").unwrap();
        assert!(read(&db, ABC).await.is_err());
        db.close().await;
        fs::remove_dir_all(dir).unwrap();
    });
}

#[test]
fn native_vault_reclaims_aborted_writes_and_keeps_unrelated_files() {
    use verafolio_lib::blobs::{commit, read};
    let dir = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    tauri::async_runtime::block_on(async {
        let db = open_vault(&dir).await.unwrap();
        let batch = serde_json::json!({"blobs":{(ABC):"YWJj"},"purge":false});
        // No sync_commit table yet, so the event transaction rolls back.
        assert!(commit(&db, batch).await.is_err());
        assert!(read(&db, ABC).await.is_err());
        db.close().await;
        let blobs = dir.join("blobs");
        fs::write(blobs.join("notes"), "keep").unwrap();
        fs::write(blobs.join(format!("{ABC}.part")), b"partial").unwrap();
        let db = open_vault(&dir).await.unwrap();
        assert!(!blobs.join(ABC).exists());
        assert!(!blobs.join(format!("{ABC}.part")).exists());
        assert_eq!(fs::read_to_string(blobs.join("notes")).unwrap(), "keep");
        db.close().await;
        fs::remove_dir_all(dir).unwrap();
    });
}

#[test]
fn native_vault_recovers_when_the_event_commit_fails_after_installing_files() {
    use verafolio_lib::blobs::{commit, read};
    let dir = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    tauri::async_runtime::block_on(async {
        let db = open_vault(&dir).await.unwrap();
        sqlx::query("CREATE TABLE accepted(data TEXT PRIMARY KEY)")
            .execute(&db)
            .await
            .unwrap();
        // A deferred constraint fails only at COMMIT, after the files have been installed.
        sqlx::query("CREATE TABLE sync_commit(data TEXT REFERENCES accepted(data) DEFERRABLE INITIALLY DEFERRED)")
            .execute(&db)
            .await
            .unwrap();
        let batch = serde_json::json!({"blobs":{(ABC):"YWJj"},"purge":false});
        let failure = commit(&db, batch.clone()).await.unwrap_err();
        assert!(
            failure
                .as_database_error()
                .unwrap()
                .is_foreign_key_violation()
        );
        assert!(read(&db, ABC).await.is_err());
        db.close().await;
        let db = open_vault(&dir).await.unwrap();
        assert!(!dir.join("blobs").join(ABC).exists());
        sqlx::query("INSERT INTO accepted VALUES (?)")
            .bind(serde_json::json!({"blobs":{},"purge":false}).to_string())
            .execute(&db)
            .await
            .unwrap();
        commit(&db, batch).await.unwrap();
        db.close().await;
        let db = open_vault(&dir).await.unwrap();
        assert_eq!(read(&db, ABC).await.unwrap(), "YWJj");
        db.close().await;
        fs::remove_dir_all(dir).unwrap();
    });
}

#[test]
fn native_vault_preserves_attachments_if_the_database_was_moved() {
    let dir = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    fs::create_dir_all(dir.join("blobs")).unwrap();
    let attachment = dir.join("blobs").join(ABC);
    fs::write(&attachment, b"abc").unwrap();
    let error = tauri::async_runtime::block_on(open_vault(&dir)).unwrap_err();
    assert_eq!(error.code(), "missing_database");
    assert_eq!(fs::read(&attachment).unwrap(), b"abc");
    assert!(!dir.join("verafolio.db").exists());
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn native_vault_only_purges_attachments_removed_from_its_index() {
    use verafolio_lib::blobs::commit;
    let dir = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    tauri::async_runtime::block_on(async {
        let db = open_vault(&dir).await.unwrap();
        sqlx::query("CREATE TABLE sync_commit (data TEXT NOT NULL)")
            .execute(&db)
            .await
            .unwrap();
        sqlx::query("CREATE TRIGGER purge AFTER INSERT ON sync_commit WHEN NEW.data->>'purge' BEGIN DELETE FROM sync_blobs; END")
            .execute(&db)
            .await
            .unwrap();
        let batch = serde_json::json!({"blobs":{(ABC):"YWJj"},"purge":false});
        commit(&db, batch).await.unwrap();
        let blobs = dir.join("blobs");
        let unknown = blobs.join("0".repeat(64));
        fs::write(&unknown, b"keep").unwrap();
        commit(&db, serde_json::json!({"blobs":{},"purge":true}))
            .await
            .unwrap();
        assert!(!blobs.join(ABC).exists());
        assert_eq!(fs::read(&unknown).unwrap(), b"keep");
        db.close().await;
        fs::remove_dir_all(dir).unwrap();
    });
}

#[test]
fn native_vault_rejects_attachments_from_a_different_index() {
    let dir = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    tauri::async_runtime::block_on(async {
        let db = open_vault(&dir).await.unwrap();
        sqlx::query("CREATE TABLE sync_commit (data TEXT NOT NULL)")
            .execute(&db)
            .await
            .unwrap();
        fs::create_dir(dir.join("blobs")).unwrap();
        let attachment = dir.join("blobs").join(ABC);
        fs::write(&attachment, b"abc").unwrap();
        let batch = serde_json::json!({"blobs":{(ABC):"YWJj"},"purge":false});
        assert!(verafolio_lib::blobs::commit(&db, batch).await.is_err());
        db.close().await;
        assert_eq!(
            open_vault(&dir).await.unwrap_err().code(),
            "mismatched_attachments"
        );
        assert_eq!(fs::read(&attachment).unwrap(), b"abc");
        fs::remove_dir_all(dir).unwrap();
    });
}

#[test]
fn native_vault_preserves_attachments_with_a_truncated_or_unindexed_database() {
    tauri::async_runtime::block_on(async {
        for name in ["verafolio.db", "openmind.db"] {
            let dir = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
            fs::create_dir_all(dir.join("blobs")).unwrap();
            let attachment = dir.join("blobs").join(ABC);
            fs::write(&attachment, b"abc").unwrap();
            let path = dir.join(name);
            fs::write(&path, b"").unwrap();
            if name == "openmind.db" {
                let db = sqlx::SqlitePool::connect_with(
                    sqlx::sqlite::SqliteConnectOptions::new().filename(&path),
                )
                .await
                .unwrap();
                sqlx::query("CREATE TABLE history (revision INTEGER)")
                    .execute(&db)
                    .await
                    .unwrap();
                db.close().await;
            }
            let original = fs::read(&path).unwrap();
            assert_eq!(open_vault(&dir).await.unwrap_err().code(), "unavailable");
            assert_eq!(fs::read(&attachment).unwrap(), b"abc");
            assert_eq!(fs::read(&path).unwrap(), original);
            fs::remove_dir_all(dir).unwrap();
        }
    });
}
