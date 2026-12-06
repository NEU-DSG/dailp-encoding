use std::fmt;
use std::str::FromStr;

/// Represents the identifier for a location of a Google Drive resource
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub enum DriveLocation {
    Url(String), // Full Google Drive URL
    DriveId(String), // Bare Google Drive ID without link
}

/// Shrotest length acepted as Drive ID to be 10 chars to prevent broken cells 
const MIN_DRIVE_ID_LEN: usize = 10;

/// Represents the operations performed on a DriveLocation
impl DriveLocation {
    /// Parses a raw cell or hard-coded string into a DriveLocation, failing if
    /// no Drive ID can be found inside of it
    pub fn parse(raw: &str) -> Result<Self, anyhow::Error> {
        let raw = raw.trim();
        if raw.is_empty() {
            return Err(anyhow::anyhow!("Drive location is empty"));
        }

        let location = if raw.starts_with("http://") || raw.starts_with("https://") {
            DriveLocation::Url(raw.to_string())
        } else {
            DriveLocation::DriveId(raw.to_string())
        };

        // Validate now so bad cells fail at the point they enter the pipeline
        location.id()?;
        Ok(location)
    }

    /// Extracts the bare Drive ID from either variant
    pub fn id(&self) -> Result<String, anyhow::Error> {
        let candidate = match self {
            DriveLocation::Url(url) => Self::id_from_url(url).ok_or_else(|| {
                anyhow::anyhow!("Could not find a Drive ID in URL '{}'", url)
            })?,
            // Bare IDs are sometimes copied with a trailing "/edit?gid=0#gid=0"
            DriveLocation::DriveId(id) => Self::strip_suffix(id),
        };

        if candidate.len() < MIN_DRIVE_ID_LEN || !Self::is_id_chars(candidate) {
            return Err(anyhow::anyhow!(
                "'{}' is not a valid Drive ID (from location '{}')",
                candidate,
                self
            ));
        }

        Ok(candidate.to_string())
    }

    /// Accessible URL for reports so users can check for document stability
    pub fn url(&self) -> String {
        match self {
            DriveLocation::Url(url) => url.clone(),
            DriveLocation::DriveId(_) => match self.id() {
                Ok(id) => format!("https://drive.google.com/open?id={}", id),
                Err(_) => self.to_string(),
            },
        }
    }

    /// Finds the ID inside the URL shapes Drive produces
    fn id_from_url(url: &str) -> Option<&str> {
        for marker in ["/d/", "/folders/"] {
            if let Some(start) = url.find(marker) {
                let id = Self::strip_suffix(&url[start + marker.len()..]);
                return Some(id).filter(|id| !id.is_empty());
            }
        }

        let start = url.find("id=")?;
        let id = Self::strip_suffix(&url[start + 3..]);
        let id = id.split('&').next().unwrap_or("");
        Some(id).filter(|id| !id.is_empty())
    }

    /// Cuts everything after the ID such as "/edit", "?usp=sharing", "#gid=0"
    fn strip_suffix(raw: &str) -> &str {
        let end = raw.find(['/', '?', '#']).unwrap_or(raw.len());
        raw[..end].trim()
    }

    /// Drive IDs only use URL safe base64 characters
    fn is_id_chars(id: &str) -> bool {
        id.chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    }
}

impl FromStr for DriveLocation {
    type Err = anyhow::Error;

    fn from_str(raw: &str) -> Result<Self, Self::Err> {
        DriveLocation::parse(raw)
    }
}

impl fmt::Display for DriveLocation {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            DriveLocation::Url(url) => write!(f, "{}", url),
            DriveLocation::DriveId(id) => write!(f, "{}", id),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const INDEX_ID: &str = "1sDTRFoJylUqsZlxU57k1Uj8oHhbM3MAzU8sDgTfO7Mk";

    /// Bare ID parses as a DriveId and returns itself
    #[test]
    fn parses_bare_id() {
        let location = DriveLocation::parse(INDEX_ID).expect("should parse");
        assert_eq!(location, DriveLocation::DriveId(INDEX_ID.to_string()));
        assert_eq!(location.id().unwrap(), INDEX_ID);
    }

    /// Full spreadsheet URL from the documentation examples parses to its ID
    #[test]
    fn parses_full_spreadsheet_url() {
        let url = format!(
            "https://docs.google.com/spreadsheets/d/{}/edit?usp=drive_web&ouid=102588769855242192956",
            INDEX_ID
        );
        let location = DriveLocation::parse(&url).expect("should parse");
        assert!(matches!(location, DriveLocation::Url(_)));
        assert_eq!(location.id().unwrap(), INDEX_ID);
        assert_eq!(location.url(), url);
    }

    /// Bare ID with a copied "/edit?gid" suffix still resolves
    #[test]
    fn parses_bare_id_with_edit_suffix() {
        let raw = format!("{}/edit?gid=0#gid=0", INDEX_ID);
        let location = DriveLocation::parse(&raw).expect("should parse");
        assert_eq!(location.id().unwrap(), INDEX_ID);
    }

    /// Folder and "open?id=" URLs resolve
    #[test]
    fn parses_folder_and_open_urls() {
        let folder = DriveLocation::parse(
            "https://drive.google.com/drive/folders/16HWpdWZ9n1-68vw5O1hSBCKN1-mcmD7H?usp=sharing",
        )
        .expect("should parse");
        assert_eq!(folder.id().unwrap(), "16HWpdWZ9n1-68vw5O1hSBCKN1-mcmD7H");

        let open = DriveLocation::parse(&format!(
            "https://drive.google.com/open?id={}&authuser=0",
            INDEX_ID
        ))
        .expect("should parse");
        assert_eq!(open.id().unwrap(), INDEX_ID);
    }

    /// Bare IDs expand to an openable URL for reports
    #[test]
    fn bare_id_expands_to_url() {
        let location = DriveLocation::parse(INDEX_ID).unwrap();
        assert_eq!(
            location.url(),
            format!("https://drive.google.com/open?id={}", INDEX_ID)
        );
    }

    /// Empty, junk, and ID-less URLs fail
    #[test]
    fn parsing_invalid_locations_fails() {
        assert!(DriveLocation::parse("").is_err());
        assert!(DriveLocation::parse("   ").is_err());
        assert!(DriveLocation::parse("TBD").is_err());
        assert!(DriveLocation::parse("not an id at all!!").is_err());
        assert!(DriveLocation::parse("https://docs.google.com/spreadsheets/").is_err());
    }
}
