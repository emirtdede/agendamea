use std::sync::OnceLock;
use std::time::Duration;

use futures_util::StreamExt;
use serde_json::{Value, json};

use crate::ai_core::types::{OllamaModelInfo, ProviderBinding};
use crate::error::{AppError, AppResult};
use crate::time_util::now_utc_iso_millis as now_iso_utc;

/// Validates Ollama base URL with strict loopback-by-default SSRF and cloud-leak protection (Section 13 & 20).
pub fn validate_ollama_url(raw_url: &str, allow_remote_host: bool) -> AppResult<String> {
    let trimmed = raw_url.trim().trim_end_matches('/');
    let parsed = url::Url::parse(trimmed)
        .map_err(|_| AppError::Validation("Invalid Ollama server URL.".to_string()))?;

    let scheme = parsed.scheme();
    if scheme != "http" && scheme != "https" {
        return Err(AppError::Validation(
            "Ollama URL must use http:// or https://.".to_string(),
        ));
    }

    if !parsed.username().is_empty()
        || parsed.password().is_some()
        || parsed.query().is_some()
        || parsed.fragment().is_some()
    {
        return Err(AppError::Validation(
            "Ollama URL must not include credentials, query parameters, or fragments.".to_string(),
        ));
    }

    let host = parsed
        .host_str()
        .ok_or_else(|| AppError::Validation("Ollama URL is missing a host.".to_string()))?
        .to_ascii_lowercase();

    let is_loopback =
        host == "127.0.0.1" || host == "localhost" || host == "::1" || host == "[::1]";
    if !is_loopback && !allow_remote_host {
        return Err(AppError::Validation(
            "Remote Ollama host blocked. Enable explicit remote-host consent to connect outside 127.0.0.1."
                .to_string(),
        ));
    }
    if !is_loopback && scheme != "https" {
        return Err(AppError::Validation(
            "Remote Ollama hosts require HTTPS for transport security.".to_string(),
        ));
    }

    let path = parsed.path().trim_end_matches('/');
    let host_formatted = if host.contains(':') && !host.starts_with('[') {
        format!("[{host}]")
    } else {
        host
    };
    let canonical = match parsed.port() {
        Some(port) => format!("{scheme}://{host_formatted}:{port}{path}"),
        None => format!("{scheme}://{host_formatted}{path}"),
    };
    Ok(canonical)
}

fn shared_ollama_client() -> &'static reqwest::Client {
    static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
    CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .no_proxy()
            .build()
            .unwrap_or_else(|_| reqwest::Client::new())
    })
}

/// Probes an Ollama server, verifies its version, lists installed models, and queries `/api/show`
/// for EACH model to verify real reported capabilities (never guesses capabilities from name alone!).
pub async fn probe_ollama(mut binding: ProviderBinding) -> AppResult<ProviderBinding> {
    let base_url = validate_ollama_url(&binding.base_url, binding.allow_remote_host)?;
    binding.base_url = base_url.clone();
    binding.last_checked_at = Some(now_iso_utc());

    let client = shared_ollama_client();

    // 1. Check /api/version
    let version_resp = client
        .get(format!("{base_url}/api/version"))
        .timeout(Duration::from_secs(6))
        .send()
        .await;
    let version = match version_resp {
        Ok(resp) if resp.status().is_success() => resp
            .json::<Value>()
            .await
            .ok()
            .and_then(|v| v.get("version").and_then(Value::as_str).map(String::from)),
        Ok(resp) => {
            binding.connected = false;
            binding.models.clear();
            binding.last_error = Some(format!("Ollama returned HTTP {}", resp.status().as_u16()));
            return Ok(binding);
        }
        Err(_) => {
            binding.connected = false;
            binding.models.clear();
            binding.last_error = Some("Ollama server is not reachable.".to_string());
            return Ok(binding);
        }
    };

    // 2. Fetch /api/tags
    let tags_resp = client
        .get(format!("{base_url}/api/tags"))
        .timeout(Duration::from_secs(6))
        .send()
        .await
        .map_err(|_| AppError::Internal("Ollama server is not reachable.".to_string()))?;

    if !tags_resp.status().is_success() {
        binding.connected = false;
        binding.last_error = Some(format!(
            "Ollama /api/tags returned HTTP {}",
            tags_resp.status().as_u16()
        ));
        return Ok(binding);
    }

    let tags_json: Value = tags_resp.json().await.map_err(|e| {
        eprintln!("[ai_core::ollama] invalid /api/tags JSON: {e}");
        AppError::Internal("Ollama returned an unreadable model list response.".to_string())
    })?;

    let raw_models = tags_json
        .get("models")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();

    let block_cloud_proxy = binding.block_cloud_proxy;
    let verified_models: Vec<OllamaModelInfo> =
        futures_util::stream::iter(raw_models.into_iter().take(40))
            .map(|item| {
                let client_ref = &client;
                let base_ref = base_url.as_str();
                async move {
                    let name = item.get("name").and_then(Value::as_str)?.to_string();
                    let size_bytes = item.get("size").and_then(Value::as_u64).unwrap_or(0);
                    let details = item.get("details");
                    let parameter_size = details
                        .and_then(|d| d.get("parameter_size"))
                        .and_then(Value::as_str)
                        .map(String::from);
                    let quantization_level = details
                        .and_then(|d| d.get("quantization_level"))
                        .and_then(Value::as_str)
                        .map(String::from);
                    let family = details
                        .and_then(|d| d.get("family"))
                        .and_then(Value::as_str)
                        .map(String::from);

                    // Query /api/show concurrently (bounded to 6 in-flight) for real reported capabilities
                    let (verified_caps, is_cloud_proxy) =
                        inspect_ollama_model_show(client_ref, base_ref, &name).await;

                    if block_cloud_proxy && is_cloud_proxy {
                        return None;
                    }

                    let supports_embedding = verified_caps
                        .iter()
                        .any(|c| c.eq_ignore_ascii_case("embedding"));
                    let supports_chat = verified_caps.iter().any(|c| {
                        c.eq_ignore_ascii_case("completion") || c.eq_ignore_ascii_case("chat")
                    });
                    let supports_vision = verified_caps
                        .iter()
                        .any(|c| c.eq_ignore_ascii_case("vision"));

                    Some(OllamaModelInfo {
                        name,
                        size_bytes,
                        parameter_size,
                        quantization_level,
                        family,
                        verified_capabilities: verified_caps,
                        supports_chat,
                        supports_embedding,
                        supports_vision,
                        is_remote_cloud_proxy: is_cloud_proxy,
                    })
                }
            })
            .buffer_unordered(6)
            .filter_map(|opt| async move { opt })
            .collect()
            .await;

    binding.connected = true;
    binding.server_version = version;
    binding.models = verified_models;
    binding.last_error = None;

    // Auto-clear stale bindings if model was uninstalled externally by the user
    if let Some(ref selected) = binding.task_assist_model
        && !binding
            .models
            .iter()
            .any(|m| m.name == *selected && m.supports_chat)
    {
        binding.task_assist_model = None;
    }
    if let Some(ref selected) = binding.semantic_search_model
        && !binding
            .models
            .iter()
            .any(|m| m.name == *selected && m.supports_embedding)
    {
        binding.semantic_search_model = None;
    }

    Ok(binding)
}

async fn inspect_ollama_model_show(
    client: &reqwest::Client,
    base_url: &str,
    model_name: &str,
) -> (Vec<String>, bool) {
    let resp = client
        .post(format!("{base_url}/api/show"))
        .timeout(Duration::from_secs(6))
        .json(&json!({ "model": model_name }))
        .send()
        .await;

    let Ok(resp) = resp else {
        return (Vec::new(), false);
    };
    if !resp.status().is_success() {
        return (Vec::new(), false);
    }
    let Ok(body) = resp.json::<Value>().await else {
        return (Vec::new(), false);
    };

    // Detect cloud proxy models (Ollama remote_model / remote_host fields or :cloud tag)
    let is_cloud = body.get("remote_host").and_then(Value::as_str).is_some()
        || body.get("remote_model").and_then(Value::as_str).is_some()
        || model_name.to_ascii_lowercase().ends_with("-cloud")
        || model_name.to_ascii_lowercase().ends_with(":cloud");

    // Extract strictly reported capabilities from Ollama >= 0.6 `/api/show`
    let mut caps: Vec<String> = body
        .get("capabilities")
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .filter_map(Value::as_str)
                .map(String::from)
                .collect()
        })
        .unwrap_or_default();

    // Compatibility fallback for older Ollama servers that omit `capabilities` array:
    // check real architecture metadata (`model_info`) rather than guessing from model name.
    if caps.is_empty() {
        let model_info = body.get("model_info").and_then(Value::as_object);
        let is_bert_or_embed = model_info.is_some_and(|obj| {
            obj.get("general.architecture")
                .and_then(Value::as_str)
                .is_some_and(|arch| {
                    arch.contains("bert") || arch.contains("nomic-bert") || arch.contains("embed")
                })
        });
        if is_bert_or_embed {
            caps.push("embedding".to_string());
        } else if body.get("template").and_then(Value::as_str).is_some() {
            caps.push("completion".to_string());
        }
    }

    (caps, is_cloud)
}

/// Runs a real tiny local completion health test against a verified Ollama chat model.
pub async fn test_ollama_model_health(
    binding: &ProviderBinding,
    model_name: &str,
) -> AppResult<u64> {
    let base_url = validate_ollama_url(&binding.base_url, binding.allow_remote_host)?;
    let start = std::time::Instant::now();
    let client = shared_ollama_client();
    let resp = client
        .post(format!("{base_url}/api/chat"))
        .timeout(Duration::from_secs(25))
        .json(&json!({
            "model": model_name,
            "stream": false,
            "options": { "num_predict": 8, "temperature": 0.0 },
            "messages": [
                { "role": "user", "content": "Reply with OK" }
            ]
        }))
        .send()
        .await
        .map_err(|_| AppError::Internal("Ollama health test failed.".to_string()))?;

    if !resp.status().is_success() {
        return Err(AppError::Internal(format!(
            "Ollama health test returned HTTP {}",
            resp.status().as_u16()
        )));
    }
    Ok(start.elapsed().as_millis() as u64)
}

/// Calls a verified Ollama chat model for structured JSON task assistance.
pub async fn ollama_chat_completion(
    binding: &ProviderBinding,
    model_name: &str,
    system_prompt: &str,
    few_shot: &[(&str, &str)],
    user_prompt: &str,
    json_mode: bool,
) -> AppResult<String> {
    let base_url = validate_ollama_url(&binding.base_url, binding.allow_remote_host)?;
    let client = shared_ollama_client();

    let mut messages = Vec::with_capacity(2 + few_shot.len() * 2);
    messages.push(json!({ "role": "system", "content": system_prompt }));
    for (example_user, example_assistant) in few_shot {
        messages.push(json!({ "role": "user", "content": example_user }));
        messages.push(json!({ "role": "assistant", "content": example_assistant }));
    }
    messages.push(json!({ "role": "user", "content": user_prompt }));

    let mut payload = json!({
        "model": model_name,
        "stream": false,
        "options": {
            "temperature": if json_mode { 0.08 } else { 0.15 },
            "num_predict": 512
        },
        "messages": messages
    });
    if json_mode {
        payload["format"] = json!("json");
    }

    let resp = client
        .post(format!("{base_url}/api/chat"))
        .timeout(Duration::from_secs(60))
        .json(&payload)
        .send()
        .await
        .map_err(|_| AppError::Internal("Ollama chat inference failed.".to_string()))?;

    if !resp.status().is_success() {
        return Err(AppError::Internal(format!(
            "Ollama chat returned HTTP {}",
            resp.status().as_u16()
        )));
    }
    let body: Value = resp.json().await.map_err(|e| {
        eprintln!("[ai_core::ollama] invalid /api/chat JSON: {e}");
        AppError::Internal("Ollama returned an unreadable chat response.".to_string())
    })?;

    body.get("message")
        .and_then(|m| m.get("content"))
        .and_then(Value::as_str)
        .map(String::from)
        .ok_or_else(|| AppError::Internal("Ollama response missing message content.".to_string()))
}

/// Calls a verified Ollama embedding model via `/api/embed`.
pub async fn ollama_embed_texts(
    binding: &ProviderBinding,
    model_name: &str,
    inputs: &[String],
) -> AppResult<Vec<Vec<f32>>> {
    let base_url = validate_ollama_url(&binding.base_url, binding.allow_remote_host)?;
    let client = shared_ollama_client();

    let resp = client
        .post(format!("{base_url}/api/embed"))
        .timeout(Duration::from_secs(30))
        .json(&json!({
            "model": model_name,
            "input": inputs
        }))
        .send()
        .await
        .map_err(|_| AppError::Internal("Ollama embedding request failed.".to_string()))?;

    if !resp.status().is_success() {
        return Err(AppError::Internal(format!(
            "Ollama /api/embed returned HTTP {}",
            resp.status().as_u16()
        )));
    }
    let body: Value = resp.json().await.map_err(|e| {
        eprintln!("[ai_core::ollama] invalid /api/embed JSON: {e}");
        AppError::Internal("Ollama returned an unreadable embedding response.".to_string())
    })?;

    let arr = body
        .get("embeddings")
        .and_then(Value::as_array)
        .ok_or_else(|| {
            AppError::Internal("Ollama /api/embed missing embeddings array.".to_string())
        })?;

    let mut vectors = Vec::with_capacity(arr.len());
    for row in arr {
        let vec_f32: Vec<f32> = row
            .as_array()
            .map(|nums| {
                nums.iter()
                    .filter_map(Value::as_f64)
                    .map(|v| v as f32)
                    .collect()
            })
            .unwrap_or_default();
        vectors.push(vec_f32);
    }
    Ok(vectors)
}

#[cfg(test)]
mod tests {
    use super::validate_ollama_url;

    #[test]
    fn ollama_url_validator_blocks_userinfo_query_fragment_and_canonicalizes() {
        assert_eq!(
            validate_ollama_url("http://127.0.0.1:11434/", false).unwrap(),
            "http://127.0.0.1:11434"
        );
        assert!(validate_ollama_url("http://user:pass@127.0.0.1:11434", false).is_err());
        assert!(validate_ollama_url("http://127.0.0.1:11434?x=1", false).is_err());
        assert!(validate_ollama_url("http://127.0.0.1:11434#frag", false).is_err());
        assert!(validate_ollama_url("http://192.168.1.20:11434", true).is_err());
        assert_eq!(
            validate_ollama_url("https://ollama.example.com:8443/", true).unwrap(),
            "https://ollama.example.com:8443"
        );
    }
}
