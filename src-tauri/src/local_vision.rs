use reqwest::{blocking::Client, redirect::Policy};
use serde::{de::DeserializeOwned, Deserialize};
use std::{io::Read, time::Duration};

type Result<T> = std::result::Result<T, String>;

fn request<T: DeserializeOwned>(endpoint: &str, payload: serde_json::Value) -> Result<T> {
    let client = Client::builder()
        .no_proxy()
        .redirect(Policy::none())
        .connect_timeout(Duration::from_secs(3))
        .timeout(Duration::from_secs(120))
        .build()
        .map_err(|_| "Could not open the local Ollama connection.")?;
    let response = client.post(format!("http://127.0.0.1:11434/api/{endpoint}"))
        .json(&payload)
        .send()
        .map_err(|_| "Could not reach Ollama on this PC. Start Ollama and try again.")?;
    if response.status().as_u16() != 200 {
        return Err(format!("Ollama returned HTTP {}. Check that the requested model is installed.", response.status().as_u16()));
    }
    let mut bytes = Vec::new();
    response.take(750_001).read_to_end(&mut bytes).map_err(|_| "Could not read the Ollama response.")?;
    if bytes.len() > 750_000 {
        return Err("The Ollama response is too large.".into());
    }
    serde_json::from_slice(&bytes).map_err(|_| "Ollama returned an invalid response.".into())
}

#[derive(Deserialize)]
struct Description {
    response: String,
}

fn check_sample(image: &str) -> Result<()> {
    if image.is_empty() || image.len() > 500_000 ||
        !image.bytes().all(|c| c.is_ascii_alphanumeric() || matches!(c, b'+' | b'/' | b'='))
    {
        return Err("The sampled frame could not be read.".into());
    }
    Ok(())
}

#[tauri::command]
pub async fn describe_picture_frame(image: String) -> Result<String> {
    tauri::async_runtime::spawn_blocking(move || {
        check_sample(&image)?;
        let result: Description = request("generate", serde_json::json!({
            "model": "moondream",
            "prompt": "Describe the visible subject, objects, setting, colors and shot size in one or two short sentences.",
            "images": [image],
            "stream": false,
            "keep_alive": "30s",
            "options": {"num_ctx": 1024, "num_batch": 32, "num_predict": 72, "temperature": 0}
        }))?;
        let text = result.response.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(500).collect::<String>();
        if text.is_empty() { return Err("The vision model did not describe the frame.".into()); }
        Ok(text)
    }).await.map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn tag_picture_frame(image: String) -> Result<String> {
    tauri::async_runtime::spawn_blocking(move || {
        check_sample(&image)?;
        let result: Description = request("generate", serde_json::json!({
            "model": "moondream",
            "prompt": "Choose the visible object classes from this list: person, animal, vehicle, building, plant, food, screen, sports equipment, furniture, instrument, book. Choose the framing from: detail, close-up, medium, wide, unknown. Return a JSON object with the class names in an objects array and the framing in a shot string. Omit objects you cannot see. Do not identify people.",
            "images": [image],
            "format": "json",
            "stream": false,
            "keep_alive": "30s",
            "options": {"num_predict": 100, "temperature": 0}
        }))?;
        if result.response.trim().is_empty() || result.response.len() > 1500 {
            return Err("The local vision model returned invalid media tags.".into());
        }
        Ok(result.response)
    }).await.map_err(|error| error.to_string())?
}

#[derive(Deserialize)]
struct Embeddings {
    embeddings: Vec<Vec<f32>>,
}

#[tauri::command]
pub async fn embed_picture_text(text: Vec<String>) -> Result<Vec<Vec<f32>>> {
    tauri::async_runtime::spawn_blocking(move || {
        if text.is_empty() || text.len() > 8 || text.iter().any(|line| line.trim().is_empty() || line.chars().count() > 500) {
            return Err("Enter up to 500 characters for each description.".into());
        }
        let count = text.len();
        let result: Embeddings = request("embed", serde_json::json!({
            "model": "all-minilm",
            "input": text,
            "keep_alive": "30s",
        }))?;
        if result.embeddings.len() != count || result.embeddings.iter().any(|values|
            !(64..=1024).contains(&values.len()) || values.iter().any(|value| !value.is_finite())
        ) {
            return Err("The local embedding model returned invalid results.".into());
        }
        Ok(result.embeddings)
    }).await.map_err(|error| error.to_string())?
}
