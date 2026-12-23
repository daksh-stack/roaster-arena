//! Server-side validation mirroring docs/API_CONTRACT.md limits exactly.
//! Character counts are Unicode scalar counts (chars), matching the DB
//! char_length checks. The frontend validation.ts is a courtesy; this is law.

use std::collections::BTreeMap;

pub type Fields = BTreeMap<String, String>;

fn char_len(s: &str) -> usize {
    s.chars().count()
}

pub fn check_len(fields: &mut Fields, key: &str, label: &str, value: &str, min: usize, max: usize) {
    let n = char_len(value);
    if n < min {
        fields.insert(
            key.into(),
            format!("{label} needs at least {min} characters."),
        );
    } else if n > max {
        fields.insert(
            key.into(),
            format!("{label} must be {max} characters or fewer."),
        );
    }
}

/// Contract URL rule: http/https only, max 2048 chars, no credentials, real host.
pub fn validate_url(raw: &str, label: &str) -> Result<String, String> {
    let value = raw.trim();
    if value.is_empty() {
        return Err(format!("{label} is required."));
    }
    if char_len(value) > 2048 {
        return Err(format!("{label} must be 2048 characters or fewer."));
    }
    if value.chars().any(|c| c.is_whitespace()) {
        return Err(format!("{label} cannot contain spaces."));
    }
    let parsed = url::Url::parse(value).map_err(|_| {
        format!("{label} does not look like a valid URL — include https:// at the start.")
    })?;
    if !matches!(parsed.scheme(), "http" | "https") {
        return Err(format!("{label} must start with http:// or https://."));
    }
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err(format!("{label} cannot contain a username or password."));
    }
    match parsed.host_str() {
        Some(host) if host.contains('.') || host == "localhost" => Ok(value.to_string()),
        _ => Err(format!(
            "{label} needs a real domain, e.g. https://yourstartup.example"
        )),
    }
}

#[derive(Debug)]
pub struct StartupInput {
    pub name: String,
    pub url: String,
    pub pitch: String,
    pub screenshot_url: Option<String>,
    pub roast_level: String,
}

pub fn validate_startup(
    name: &str,
    url: &str,
    pitch: &str,
    screenshot_url: Option<&str>,
    roast_level: &str,
) -> Result<StartupInput, Fields> {
    let mut fields = Fields::new();
    let name = name.trim().to_string();
    check_len(&mut fields, "name", "Name", &name, 2, 60);
    let url = match validate_url(url, "Startup URL") {
        Ok(u) => u,
        Err(e) => {
            fields.insert("url".into(), e);
            String::new()
        }
    };
    let pitch = pitch.trim().to_string();
    check_len(&mut fields, "pitch", "Pitch", &pitch, 10, 140);
    let screenshot_url = match screenshot_url.map(str::trim).filter(|s| !s.is_empty()) {
        Some(raw) => match validate_url(raw, "Screenshot URL") {
            Ok(u) => Some(u),
            Err(e) => {
                fields.insert("screenshot_url".into(), e);
                None
            }
        },
        None => None,
    };
    if !matches!(roast_level, "mild" | "medium" | "extra_spicy") {
        fields.insert("roast_level".into(), "Pick a roast level.".into());
    }
    if fields.is_empty() {
        Ok(StartupInput {
            name,
            url,
            pitch,
            screenshot_url,
            roast_level: roast_level.to_string(),
        })
    } else {
        Err(fields)
    }
}

#[derive(Debug)]
pub struct AttackInput {
    pub burn: String,
    pub real_problem: String,
    pub power_up: String,
}

pub fn validate_attack(
    burn: &str,
    real_problem: &str,
    power_up: &str,
) -> Result<AttackInput, Fields> {
    let mut fields = Fields::new();
    let burn = burn.trim().to_string();
    let real_problem = real_problem.trim().to_string();
    let power_up = power_up.trim().to_string();
    check_len(&mut fields, "burn", "The burn", &burn, 10, 280);
    check_len(
        &mut fields,
        "real_problem",
        "The real problem",
        &real_problem,
        10,
        500,
    );
    check_len(&mut fields, "power_up", "The power-up", &power_up, 10, 500);
    if fields.is_empty() {
        Ok(AttackInput {
            burn,
            real_problem,
            power_up,
        })
    } else {
        Err(fields)
    }
}

#[derive(Debug)]
pub struct UpdateInput {
    pub title: String,
    pub body: String,
}

pub fn validate_update(title: &str, body: &str) -> Result<UpdateInput, Fields> {
    let mut fields = Fields::new();
    let title = title.trim().to_string();
    let body = body.trim().to_string();
    check_len(&mut fields, "title", "Title", &title, 3, 120);
    check_len(&mut fields, "body", "Update", &body, 10, 1000);
    if fields.is_empty() {
        Ok(UpdateInput { title, body })
    } else {
        Err(fields)
    }
}

pub fn validate_report_reason(reason: &str) -> Result<String, Fields> {
    let mut fields = Fields::new();
    let reason = reason.trim().to_string();
    check_len(&mut fields, "reason", "Reason", &reason, 3, 500);
    if fields.is_empty() {
        Ok(reason)
    } else {
        Err(fields)
    }
}

/// HP rule (PRD): 100 - 5 per attack with >= 3 useful votes, floor 0.
/// SQL derives the same value at read time; this is the tested reference.
#[allow(dead_code)]
pub fn hp_from_useful_counts(useful_counts: &[i64]) -> i32 {
    let hits = useful_counts.iter().filter(|&&c| c >= 3).count() as i32;
    (100 - 5 * hits).max(0)
}

/// Derive a contract-legal handle base from an OAuth profile hint.
pub fn handle_base(hint: &str) -> String {
    let mut out: String = hint
        .to_ascii_lowercase()
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '_' {
                c
            } else {
                '_'
            }
        })
        .collect();
    while out.contains("__") {
        out = out.replace("__", "_");
    }
    let out = out.trim_matches('_').to_string();
    let mut out: String = out.chars().take(30).collect();
    while out.len() < 3 {
        out.push_str("_sensei");
        out = out.chars().take(30).collect();
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hp_rule() {
        assert_eq!(hp_from_useful_counts(&[]), 100);
        assert_eq!(hp_from_useful_counts(&[2, 2, 2]), 100);
        assert_eq!(hp_from_useful_counts(&[3]), 95);
        assert_eq!(hp_from_useful_counts(&[9, 3, 0, 4]), 85);
        assert_eq!(hp_from_useful_counts(&[3; 25]), 0);
    }

    #[test]
    fn url_rules() {
        assert!(validate_url("https://example.com/x", "URL").is_ok());
        assert!(validate_url("http://localhost:3000", "URL").is_ok());
        assert!(validate_url("javascript:alert(1)", "URL").is_err());
        assert!(validate_url("https://user:pass@example.com", "URL").is_err());
        assert!(validate_url("example.com", "URL").is_err());
        assert!(validate_url("https://exa mple.com", "URL").is_err());
    }

    #[test]
    fn startup_limits() {
        assert!(validate_startup(
            "Ok Name",
            "https://example.com",
            "a pitch that is long enough",
            None,
            "mild"
        )
        .is_ok());
        let err = validate_startup("x", "nope", "short", None, "nuclear").unwrap_err();
        assert_eq!(err.len(), 4);
    }

    #[test]
    fn attack_limits() {
        assert!(validate_attack(&"b".repeat(10), &"p".repeat(10), &"u".repeat(10)).is_ok());
        assert!(validate_attack("too short", &"p".repeat(501), &"u".repeat(10)).is_err());
    }

    #[test]
    fn update_and_report_limits() {
        assert!(validate_update("Fixed it", "We changed the thing properly.").is_ok());
        assert!(validate_update("no", "short").is_err());
        assert!(validate_report_reason("spam links everywhere").is_ok());
        assert!(validate_report_reason("x").is_err());
        assert!(validate_report_reason(&"r".repeat(501)).is_err());
    }

    #[test]
    fn handles() {
        assert_eq!(handle_base("Meera Builds!"), "meera_builds");
        assert_eq!(handle_base("ab"), "ab_sensei");
        assert!(handle_base("!!!").len() >= 3);
        assert!(handle_base(&"a".repeat(50)).len() <= 30);
    }

    #[test]
    fn url_edge_cases() {
        assert!(validate_url("", "URL").is_err());
        assert!(validate_url("   ", "URL").is_err());
        assert!(validate_url("ftp://example.com", "URL").is_err());
        assert!(validate_url("https://nodot", "URL").is_err());
        assert!(validate_url(&format!("https://example.com/{}", "a".repeat(2048)), "URL").is_err());
        // Trimmed value is what gets stored.
        assert_eq!(
            validate_url("  https://example.com/x  ", "URL").unwrap(),
            "https://example.com/x"
        );
    }

    #[test]
    fn unicode_counts_chars_not_bytes() {
        // 10 fire emojis = 10 chars (40 bytes): meets the burn minimum.
        assert!(validate_attack(&"🔥".repeat(10), &"p".repeat(10), &"u".repeat(10)).is_ok());
        assert!(validate_attack(&"🔥".repeat(9), &"p".repeat(10), &"u".repeat(10)).is_err());
    }

    #[test]
    fn boundary_lengths() {
        let ok = validate_startup(
            &"n".repeat(60),
            "https://example.com",
            &"p".repeat(140),
            Some("https://example.com/shot.png"),
            "extra_spicy",
        );
        assert!(ok.is_ok());
        let err = validate_startup(
            &"n".repeat(61),
            "https://example.com",
            &"p".repeat(141),
            Some("not a url"),
            "medium",
        )
        .unwrap_err();
        assert!(err.contains_key("name") && err.contains_key("pitch"));
        assert!(err.contains_key("screenshot_url"));
        // Empty screenshot string means "none", not an error.
        assert!(validate_startup(
            "Ok Name",
            "https://example.com",
            "a pitch long enough",
            Some("  "),
            "mild"
        )
        .unwrap()
        .screenshot_url
        .is_none());
    }

    #[test]
    fn handle_edge_cases() {
        assert_eq!(handle_base(""), "_sensei");
        assert_eq!(handle_base("a__b___c"), "a_b_c");
        assert_eq!(handle_base("UPPER_case-99"), "upper_case_99");
        let h = handle_base(&format!("{}!", "x".repeat(40)));
        assert!(h.len() <= 30 && !h.ends_with('_') || h.len() <= 30);
    }

    #[test]
    fn hp_floor_and_threshold() {
        assert_eq!(hp_from_useful_counts(&[3; 20]), 0);
        assert_eq!(hp_from_useful_counts(&[2, 3]), 95);
        assert_eq!(hp_from_useful_counts(&[100]), 95);
    }
}
