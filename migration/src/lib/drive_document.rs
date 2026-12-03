use dailp::Translation;

use crate::drive_api::{self, DriveError};
use crate::drive_object::{DriveMimeType, DriveObject};

/// Represents a Google Doc exported as plain text, generally a translation
/// linked from a Document Sheet's metadata
#[derive(Debug, Clone, PartialEq)]
pub struct DriveDocument {
    pub id: String, // Bare Drive ID
    pub name: String, // File name on Drive
    pub contents: String, // Full plain text export (with title and footnotes)
    pub object: DriveObject, // DriveObject this document was created from
}

/// Represents the operations performed on a DriveDocument
impl DriveDocument {
    /// Exports the object as plain text through Drive API files.export
    pub async fn try_from_drive_object(object: &DriveObject) -> Result<Self, DriveError> {
        Self::validate(object)?;

        let api_key = drive_api::api_key()?;
        let url = format!(
            "https://www.googleapis.com/drive/v3/files/{}/export",
            object.id
        );

        let response = drive_api::send_with_backoff(&object.id, || {
            drive_api::client()
                .get(&url)
                .query(&[("mimeType", "text/plain"), ("key", api_key.as_str())])
        })
        .await?;

        let contents = response.text().await.map_err(|e| {
            DriveError::Other(format!(
                "Failed to read export body for '{}': {}",
                object.id, e
            ))
        })?;

        Self::from_contents(object, contents)
    }

    /// Checks the object is a Google Doc
    pub fn validate(object: &DriveObject) -> Result<(), DriveError> {
        if object.mime_type != DriveMimeType::Document {
            return Err(DriveError::WrongMimeType {
                expected: DriveMimeType::DOCUMENT.to_string(),
                found: object.mime_type.as_str().to_string(),
            });
        }
        Ok(())
    }

    /// Builds a DriveDocument from exported text
    pub fn from_contents(object: &DriveObject, contents: String) -> Result<Self, DriveError> {
        Self::validate(object)?;

        // Drive prefixes text exports with a UTF-8 byte order mark
        let contents = contents.trim_start_matches('\u{feff}').to_string();

        if contents.trim().is_empty() {
            return Err(DriveError::Other(format!(
                "Google Doc '{}' is empty",
                object.title
            )));
        }

        Ok(DriveDocument {
            id: object.id.clone(),
            name: object.title.clone(),
            contents,
            object: object.clone(),
        })
    }

    /// Parses the contents into Dailp's Translation type, except past the
    /// first horizontal line and footnote markers
    pub fn into_translation(&self) -> Result<Translation, anyhow::Error> {
        crate::translation_doc::parse_body(&self.contents)
            .map_err(|e| anyhow::anyhow!("Translation doc '{}' ({}): {}", self.name, self.id, e))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::drive_location::DriveLocation;
    use dailp::chrono::Utc;

    const BIBLE_ID: &str = "1V6pGkoRjGGMaFrP14B-8L9Zq1cjNfyioMn-l9Uhmp7M";

    /// Build a DriveObject mock from the documentation examples
    fn object(mime_type: DriveMimeType) -> DriveObject {
        DriveObject {
            id: BIBLE_ID.to_string(),
            title: "The Bible".to_string(),
            location: DriveLocation::parse(BIBLE_ID).unwrap(),
            mime_type,
            last_edited: Utc::now(),
            doctype: None,
            last_retrieved: None,
        }
    }

    /// Mock export parsed with no issues, BOM removed
    #[test]
    fn builds_from_contents() {
        let document = DriveDocument::from_contents(
            &object(DriveMimeType::Document),
            "\u{feff}In the beginning.\n\nSecond paragraph.".to_string(),
        )
        .expect("should build");
        assert_eq!(document.name, "The Bible");
        assert!(document.contents.starts_with("In the beginning."));
    }

    /// Mock export parses into a translation
    #[test]
    fn into_translation_parses_paragraphs() {
        let document = DriveDocument::from_contents(
            &object(DriveMimeType::Document),
            "First.\n\nSecond.\n\n________\n\nFootnotes".to_string(),
        )
        .unwrap();
        let translation = document.into_translation().expect("should parse");
        assert_eq!(translation.paragraphs.len(), 2);
    }

    /// A spreadsheet cannot become a document
    #[test]
    fn spreadsheet_mime_type_fails() {
        assert!(matches!(
            DriveDocument::from_contents(&object(DriveMimeType::Spreadsheet), "text".to_string()),
            Err(DriveError::WrongMimeType { .. })
        ));
    }

    /// Mock export with only whitespace fails
    #[test]
    fn empty_export_fails() {
        assert!(DriveDocument::from_contents(
            &object(DriveMimeType::Document),
            "\u{feff}  \n ".to_string()
        )
        .is_err());
    }
}
