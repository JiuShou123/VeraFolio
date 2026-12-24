use crate::VaultError;
use base64::{Engine, engine::general_purpose::STANDARD};
use sha2::{Digest, Sha256};
use sqlx::SqlitePool;
use std::{
    fs,
    io::{self, Write},
    path::{Path, PathBuf},
};

fn root(db: &SqlitePool) -> PathBuf {
    db.connect_options()
        .get_filename()
        .parent()
        .unwrap()
        .join("blobs")
}

fn is_link(meta: &fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        std::os::windows::fs::MetadataExt::file_attributes(meta) & 0x400 != 0
    }
    #[cfg(not(windows))]
    {
        meta.is_symlink()
    }
}

fn directory(db: &SqlitePool) -> io::Result<PathBuf> {
    let dir = root(db);
    fs::create_dir_all(&dir)?;
    let meta = fs::symlink_metadata(&dir)?;
    if !meta.is_dir() || is_link(&meta) {
        return Err(io::ErrorKind::PermissionDenied.into());
    }

    Ok(dir)
}

fn verify(hash: &str, bytes: &[u8]) -> io::Result<()> {
    if Sha256::digest(bytes)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect::<String>()
        != hash
    {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "SHA-256 mismatch",
        ));
    }
    Ok(())
}

fn stage(dir: &Path, hash: &str, data: &str) -> io::Result<PathBuf> {
    let bytes = STANDARD.decode(data).map_err(io::Error::other)?;
    verify(hash, &bytes)?;
    let temp = dir.join(format!("{hash}.part"));
    if temp.try_exists()? {
        fs::remove_file(&temp)?;
    }
    let mut file = fs::File::create_new(&temp)?;
    file.write_all(&bytes)?;
    file.sync_all()?;
    Ok(temp)
}

fn install(dir: &Path, hash: &str, temp: PathBuf) -> io::Result<()> {
    fs::rename(temp, dir.join(hash))?;
    #[cfg(unix)]
    fs::File::open(dir)?.sync_all()?;
    Ok(())
}

pub(crate) async fn migrate(db: &SqlitePool) -> Result<(), VaultError> {
    let mut tx = db.begin_with("BEGIN IMMEDIATE").await?;
    if !root(db).try_exists()? {
        sqlx::query(
            "CREATE TABLE IF NOT EXISTS sync_blobs (hash TEXT PRIMARY KEY, data TEXT NOT NULL)",
        )
        .execute(&mut *tx)
        .await?;
    }
    sqlx::query("CREATE TABLE IF NOT EXISTS blob_purge (hash TEXT PRIMARY KEY)")
        .execute(&mut *tx)
        .await?;
    sqlx::query(
        "CREATE TRIGGER IF NOT EXISTS queue_blob_purge AFTER DELETE ON sync_blobs
         BEGIN INSERT OR IGNORE INTO blob_purge VALUES (OLD.hash); END",
    )
    .execute(&mut *tx)
    .await?;
    if root(db).try_exists()? {
        let dir = directory(db)?;
        let known = sqlx::query_scalar::<_, String>(
            "SELECT hash FROM sync_blobs UNION ALL SELECT hash FROM blob_purge",
        )
        .fetch_all(&mut *tx)
        .await?
        .into_iter()
        .collect::<std::collections::HashSet<_>>();
        for entry in fs::read_dir(dir)? {
            let entry = entry?;
            let name = entry.file_name();
            let Some(name) = name.to_str() else { continue };
            if !entry.file_type()?.is_file() {
                continue;
            }
            if valid_hash(name) && !known.contains(name) {
                return Err(VaultError::MismatchedAttachments);
            }
            if name.strip_suffix(".part").is_some_and(valid_hash) {
                fs::remove_file(entry.path())?;
            }
        }
    }
    let legacy = sqlx::query_scalar::<_, String>("SELECT hash FROM sync_blobs WHERE data!='@'")
        .fetch_all(&mut *tx)
        .await?;
    for hash in legacy {
        let data = sqlx::query_scalar::<_, String>("SELECT data FROM sync_blobs WHERE hash=?")
            .bind(&hash)
            .fetch_one(&mut *tx)
            .await?;
        let dir = directory(db)?;
        install(&dir, &hash, stage(&dir, &hash, &data)?)?;
        sqlx::query("UPDATE sync_blobs SET data='@' WHERE hash=?")
            .bind(&hash)
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;
    prune(db).await?;
    Ok(())
}

// The SQLite writer lock excludes in-flight file installs, even across desktop processes.
async fn prune(db: &SqlitePool) -> sqlx::Result<()> {
    let mut tx = db.begin_with("BEGIN IMMEDIATE").await?;
    let removed = sqlx::query_scalar::<_, String>(
        "SELECT hash FROM blob_purge EXCEPT SELECT hash FROM sync_blobs",
    )
    .fetch_all(&mut *tx)
    .await?;
    for hash in removed {
        if !valid_hash(&hash) {
            return Err(io::Error::from(io::ErrorKind::InvalidData).into());
        }
        let path = directory(db)?.join(hash);
        if path.try_exists()? {
            fs::remove_file(path)?;
        }
    }
    sqlx::query("DELETE FROM blob_purge")
        .execute(&mut *tx)
        .await?;
    tx.commit().await
}

fn valid_hash(hash: &str) -> bool {
    hash.len() == 64
        && hash
            .bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

pub async fn read(db: &SqlitePool, hash: &str) -> sqlx::Result<String> {
    if !valid_hash(hash) {
        return Err(io::Error::from(io::ErrorKind::InvalidInput).into());
    }
    sqlx::query("SELECT 1 FROM sync_blobs WHERE hash=? AND data='@'")
        .bind(hash)
        .fetch_one(db)
        .await?;
    let path = directory(db)?.join(hash);
    let meta = fs::symlink_metadata(&path)?;
    if !meta.is_file() || is_link(&meta) {
        return Err(io::Error::from(io::ErrorKind::PermissionDenied).into());
    }
    let bytes = fs::read(path)?;
    verify(hash, &bytes)?;
    Ok(STANDARD.encode(bytes))
}

pub async fn commit(db: &SqlitePool, mut batch: serde_json::Value) -> sqlx::Result<()> {
    let blobs = batch
        .get_mut("blobs")
        .and_then(|v| v.as_object_mut())
        .ok_or(io::ErrorKind::InvalidInput)
        .map_err(io::Error::from)?;
    let mut tx = db.begin_with("BEGIN IMMEDIATE").await?;
    if !blobs.is_empty() {
        let dir = directory(db)?;
        let hashes = serde_json::json!(blobs.keys().collect::<Vec<_>>()).to_string();
        // Journal new files before rename. A concurrent prune can run when we release the writer lock.
        loop {
            let reserved = sqlx::query_scalar::<_, String>(
                "INSERT OR IGNORE INTO blob_purge SELECT value FROM json_each(?)
                 WHERE value NOT IN (SELECT hash FROM sync_blobs) RETURNING hash",
            )
            .bind(&hashes)
            .fetch_all(&mut *tx)
            .await?;
            if reserved.is_empty() {
                break;
            }
            for hash in reserved {
                if !valid_hash(&hash) || dir.join(hash).try_exists()? {
                    return Err(io::Error::from(io::ErrorKind::InvalidData).into());
                }
            }
            tx.commit().await?;
            tx = db.begin_with("BEGIN IMMEDIATE").await?;
        }
        sqlx::query("DELETE FROM blob_purge WHERE hash IN (SELECT value FROM json_each(?))")
            .bind(hashes)
            .execute(&mut *tx)
            .await?;
    }
    let mut staged = Vec::new();
    for (hash, data) in std::mem::take(blobs) {
        let data = data
            .as_str()
            .ok_or(io::ErrorKind::InvalidInput)
            .map_err(io::Error::from)?;
        let dir = directory(db)?;
        let temp = stage(&dir, &hash, data)?;
        sqlx::query("INSERT OR IGNORE INTO sync_blobs VALUES(?, '@')")
            .bind(&hash)
            .execute(&mut *tx)
            .await?;
        staged.push((dir, hash, temp));
    }
    sqlx::query("INSERT INTO sync_commit VALUES(?)")
        .bind(batch.to_string())
        .execute(&mut *tx)
        .await?;
    for (dir, hash, temp) in staged {
        install(&dir, &hash, temp)?;
    }
    tx.commit().await?;
    if batch["purge"] == true {
        prune(db).await?;
    }
    Ok(())
}
