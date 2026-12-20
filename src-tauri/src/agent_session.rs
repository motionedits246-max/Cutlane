// Only the editor explicitly launched in agent mode accepts requests. The client
// and editor exchange complete JSON files in a fresh user-private directory.
use serde_json::Value;
use std::{fs, io::Write, path::PathBuf};
use uuid::Uuid;

fn directory() -> Option<PathBuf> {
    let dir = PathBuf::from(std::env::var_os("CUTLANE_AGENT_DIR")?);
    (dir.is_absolute() && dir.is_dir()).then_some(dir)
}

pub fn enabled() -> bool {
    directory().is_some()
}

#[tauri::command]
pub fn agent_session() -> Option<String> {
    directory().map(|_| std::env::var("CUTLANE_AGENT_PROJECT").unwrap_or_default())
}

#[tauri::command]
pub fn agent_receive() -> Result<Option<Value>, String> {
    let dir = directory().ok_or("Agent mode is off.")?;
    for entry in fs::read_dir(&dir).map_err(|e| e.to_string())?.flatten() {
        let path = entry.path();
        if path.extension().and_then(|v| v.to_str()) != Some("request") { continue; }
        let Some(id) = path.file_stem().and_then(|s| s.to_str()).and_then(|s| Uuid::parse_str(s).ok()) else { continue; };
        if !entry.file_type().is_ok_and(|kind| kind.is_file()) { continue; }
        let claimed = dir.join(format!("{id}.running"));
        if fs::rename(&path, &claimed).is_err() { continue; }
        let data = fs::read(&claimed);
        let _ = fs::remove_file(&claimed);
        let Ok(bytes) = data else { continue; };
        let Ok(request) = serde_json::from_slice::<Value>(&bytes) else { continue; };
        if request["id"].as_str() == Some(id.to_string().as_str()) {
            return Ok(Some(request));
        }
    }
    Ok(None)
}

#[tauri::command]
pub fn agent_reply(id: String, reply: Value) -> Result<(), String> {
    let dir = directory().ok_or("Agent mode is off.")?;
    let id = Uuid::parse_str(&id).map_err(|e| e.to_string())?;
    let mut output = tempfile::NamedTempFile::new_in(&dir).map_err(|e| e.to_string())?;
    serde_json::to_writer(&mut output, &reply).map_err(|e| e.to_string())?;
    output.flush().map_err(|e| e.to_string())?;
    output.persist_noclobber(dir.join(format!("{id}.response"))).map_err(|e| e.to_string())?;
    Ok(())
}
