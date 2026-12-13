use std::time::Duration;

use serde::Deserialize;

const RELEASES_LATEST_URL: &str = "https://github.com/YangMingSJTU/LullRest/releases/latest";
const GITHUB_LATEST_API: &str =
    "https://api.github.com/repos/YangMingSJTU/LullRest/releases/latest";

#[derive(Deserialize)]
struct GitHubLatestRelease {
    tag_name: Option<String>,
}

fn parse_tag_from_location(location: &str) -> Option<String> {
    let (_, tail) = location.split_once("/releases/tag/")?;
    let tag = tail
        .split(['?', '#', '/'])
        .next()
        .map(str::trim)
        .unwrap_or("");
    if tag.is_empty() {
        None
    } else {
        Some(tag.to_string())
    }
}

pub async fn fetch_latest_tag(app_version: &str) -> Result<String, String> {
    let client = reqwest::Client::builder()
        .user_agent(format!("LullRest/{}", app_version))
        .redirect(reqwest::redirect::Policy::none())
        .connect_timeout(Duration::from_secs(8))
        .timeout(Duration::from_secs(12))
        .build()
        .map_err(|e| format!("Failed to build HTTP client: {}", e))?;

    // Primary: resolve the 302 Location header from `/releases/latest` (avoids API rate limits)
    let redirect_err = match client.get(RELEASES_LATEST_URL).send().await {
        Ok(res) if res.status().is_redirection() => {
            if let Some(tag) = res
                .headers()
                .get(reqwest::header::LOCATION)
                .and_then(|v| v.to_str().ok())
                .and_then(parse_tag_from_location)
            {
                return Ok(tag);
            }
            format!(
                "Redirect {} missing /releases/tag/ Location header",
                res.status()
            )
        }
        Ok(res) => format!("Unexpected status from releases/latest: {}", res.status()),
        Err(e) => format!("Redirect check error: {}", e),
    };

    // Fallback: GitHub REST API
    let api_err = match client
        .get(GITHUB_LATEST_API)
        .header(reqwest::header::ACCEPT, "application/vnd.github+json")
        .send()
        .await
    {
        Ok(res) if res.status().is_success() => {
            match res.json::<GitHubLatestRelease>().await {
                Ok(data) => {
                    if let Some(tag) = data
                        .tag_name
                        .as_deref()
                        .map(str::trim)
                        .filter(|s| !s.is_empty())
                    {
                        return Ok(tag.to_string());
                    }
                    "API JSON missing tag_name".to_string()
                }
                Err(e) => format!("API JSON decode error: {}", e),
            }
        }
        Ok(res) => format!("API returned HTTP {}", res.status()),
        Err(e) => format!("API request error: {}", e),
    };

    let detail = format!("{}; fallback: {}", redirect_err, api_err);
    eprintln!("[LullRest] Update check failed: {}", detail);
    Err(detail)
}

#[cfg(test)]
mod tests {
    use super::parse_tag_from_location;

    #[test]
    fn parses_full_release_tag_url() {
        assert_eq!(
            parse_tag_from_location("https://github.com/YangMingSJTU/LullRest/releases/tag/v0.1.3"),
            Some("v0.1.3".to_string())
        );
    }

    #[test]
    fn parses_relative_path_and_strips_query_fragment_slash() {
        assert_eq!(
            parse_tag_from_location("/YangMingSJTU/LullRest/releases/tag/v0.1.3"),
            Some("v0.1.3".to_string())
        );
        assert_eq!(
            parse_tag_from_location(
                "https://github.com/YangMingSJTU/LullRest/releases/tag/v0.1.3/?ref=1#top"
            ),
            Some("v0.1.3".to_string())
        );
    }

    #[test]
    fn rejects_non_tag_redirect_locations() {
        assert_eq!(
            parse_tag_from_location("https://github.com/YangMingSJTU/LullRest/releases"),
            None
        );
        assert_eq!(
            parse_tag_from_location("https://github.com/YangMingSJTU/LullRest/releases/tag/"),
            None
        );
    }

    #[test]
    #[ignore = "hits live GitHub network; run explicitly with --ignored"]
    fn live_fetch_latest_tag_smoke() {
        let tag = tauri::async_runtime::block_on(super::fetch_latest_tag("0.1.4"))
            .expect("fetch_latest_tag should succeed against GitHub");
        assert!(tag.starts_with('v'), "unexpected tag format: {}", tag);
        println!("Resolved latest tag: {}", tag);
    }
}
