use reqwest::{blocking::{Client, Response}, redirect::Policy};
use serde::{de::DeserializeOwned, Deserialize, Serialize};
use std::{collections::HashSet, io::Read, time::Duration};

type Result<T> = std::result::Result<T, String>;

#[derive(Deserialize, Serialize)]
pub struct Language {
    code: String,
    name: String,
    #[serde(default)]
    targets: Vec<String>,
}

fn client() -> Result<Client> {
    Client::builder()
        .no_proxy()
        .redirect(Policy::none())
        .connect_timeout(Duration::from_secs(3))
        .timeout(Duration::from_secs(75))
        .build()
        .map_err(|_| "Could not open the local translation connection.".into())
}

fn address(port: u16, path: &str) -> Result<String> {
    if port == 0 {
        return Err("Choose a valid LibreTranslate port.".into());
    }
    Ok(format!("http://127.0.0.1:{port}/{path}"))
}

fn read<T: DeserializeOwned>(response: reqwest::Result<Response>) -> Result<T> {
    let response = response.map_err(|_| "Could not reach LibreTranslate on this PC. Check that it is running.")?;
    if response.status().as_u16() != 200 {
        return Err(format!("LibreTranslate rejected the request (HTTP {}). Check the language models and service settings.", response.status().as_u16()));
    }
    let mut bytes = Vec::new();
    response.take(1_000_001).read_to_end(&mut bytes).map_err(|_| "Could not read the LibreTranslate response.")?;
    if bytes.len() > 1_000_000 {
        return Err("The LibreTranslate response is too large.".into());
    }
    serde_json::from_slice(&bytes).map_err(|_| "LibreTranslate returned an invalid response.".into())
}

fn language_code(value: &str) -> bool {
    (2..=15).contains(&value.len()) && value.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'-')
}

fn translation_languages(port: u16) -> Result<Vec<Language>> {
    let languages: Vec<Language> = read(client()?.get(address(port, "languages")?).send())?;
    let mut seen = HashSet::new();
    let mut languages: Vec<_> = languages.into_iter().take(200)
        .filter(|lang| language_code(&lang.code) && !lang.name.trim().is_empty() && lang.name.len() <= 120 && seen.insert(lang.code.clone()))
        .collect();
    for language in &mut languages {
        let mut targets = HashSet::new();
        language.targets.retain(|code| code != &language.code && seen.contains(code) && targets.insert(code.clone()));
    }
    Ok(languages)
}

#[tauri::command]
pub async fn local_translation_languages(port: u16) -> Result<Vec<Language>> {
    tauri::async_runtime::spawn_blocking(move || translation_languages(port)).await.map_err(|error| error.to_string())?
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Translation {
    translated_text: TranslationText,
}

#[derive(Deserialize)]
#[serde(untagged)]
enum TranslationText {
    Batch(Vec<String>),
    Single(String),
}

#[tauri::command]
pub async fn translate_caption_batch(port: u16, source: String, target: String, text: Vec<String>) -> Result<Vec<String>> {
    tauri::async_runtime::spawn_blocking(move || {
        if !language_code(&source) || !language_code(&target) || source == target || text.is_empty() ||
            text.len() > 24 || text.iter().any(|part| part.trim().is_empty() || part.encode_utf16().count() > 1000)
        {
            return Err("Choose different languages and valid caption text.".into());
        }
        let length = text.len();
        let request = serde_json::json!({ "q": text, "source": source, "target": target, "format": "text" });
        let result: Translation = read(client()?.post(address(port, "translate")?).json(&request).send())?;
        let captions = match result.translated_text {
            TranslationText::Batch(lines) => lines,
            TranslationText::Single(line) => vec![line],
        };
        if captions.len() != length || captions.iter().any(|line| line.trim().is_empty()) {
            return Err("LibreTranslate did not return every caption.".into());
        }
        Ok(captions)
    }).await.map_err(|error| error.to_string())?
}
