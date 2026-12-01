use std::collections::HashMap;

use dailp::chrono::{DateTime, Utc};
use serde::Deserialize;

use crate::dailp_doctype::DailpDoctype;
use crate::drive_api::{self, DriveError};
use crate::drive_location::DriveLocation;

/// Drive file property holding the DAILP doctype label
pub const DOCTYPE_PROPERTY: &str = "dailp_doctype";

/// Drive file property holding the RFC 3339 time of the last successful import
pub const LAST_RETRIEVED_PROPERTY: &str = "dailp_last_retrieved";

/// Fields requested from files.get
const FILE_FIELDS: &str = "id,name,mimeType,modifiedTime,trashed,properties";

/// Represents the MIME types of Drive files the migration cares about
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum DriveMimeType {
    Spreadsheet, // "application/vnd.google-apps.spreadsheet"
    Document, // "application/vnd.google-apps.document"
    Folder, // "application/vnd.google-apps.folder"
    Other(String), // Any other MIME type
}

/// Represents the operations performed on a DriveMimeType
impl DriveMimeType {
    pub const SPREADSHEET: &'static str = "application/vnd.google-apps.spreadsheet";
    pub const DOCUMENT: &'static str = "application/vnd.google-apps.document";
    pub const FOLDER: &'static str = "application/vnd.google-apps.folder";

    /// Maps the raw MIME string from Drive
    pub fn parse(raw: &str) -> Self {
        match raw {
            Self::SPREADSHEET => DriveMimeType::Spreadsheet,
            Self::DOCUMENT => DriveMimeType::Document,
            Self::FOLDER => DriveMimeType::Folder,
            other => DriveMimeType::Other(other.to_string()),
        }
    }

    /// Raw MIME string saved for error messages and reports
    pub fn as_str(&self) -> &str {
        match self {
            DriveMimeType::Spreadsheet => Self::SPREADSHEET,
            DriveMimeType::Document => Self::DOCUMENT,
            DriveMimeType::Folder => Self::FOLDER,
            DriveMimeType::Other(raw) => raw,
        }
    }
}

/// Represents a Google Drive object as returned by Drive API files.get
#[derive(Debug, Clone, PartialEq)]
pub struct DriveObject {
    /// Bare Drive ID
    pub id: String,
    /// File name on Drive
    pub title: String,
    /// Where this object was requested from, kept for reports
    pub location: DriveLocation,
    /// MIME type from "mimeType"
    pub mime_type: DriveMimeType,
    /// Last time anyone edited the file from "modifiedTime"
    pub last_edited: DateTime<Utc>,
    /// Doctype from the "dailp_doctype" property and None if never labeled
    pub doctype: Option<DailpDoctype>,
    /// Last successful import from the "dailp_last_retrieved" property  and None if never imported
    pub last_retrieved: Option<DateTime<Utc>>,
}

/// Represents a doctype that was changed to match the SheetInput to be printed to the
/// console as a note
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DoctypeChange {
    pub old: Option<DailpDoctype>,
    pub new: DailpDoctype,
}

/// Represents the raw files.get response body
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileMetadata {
    pub id: String,
    pub name: String,
    pub mime_type: String,
    pub modified_time: String,
    #[serde(default)]
    pub trashed: bool,
    #[serde(default)]
    pub properties: HashMap<String, String>,
}

/// Represents the operations performed on a DriveObject
impl DriveObject {
    /// Calls Drive API files.get for the location which faisl on
    /// 1. 404 trashed files
    /// 2. 401/403 permissions 
    /// 3. 403 daily limits
    pub async fn new(location: &DriveLocation) -> Result<Self, DriveError> {
        let id = location
            .id()
            .map_err(|e| DriveError::Other(e.to_string()))?;
        let api_key = drive_api::api_key()?;
        let url = format!("https://www.googleapis.com/drive/v3/files/{}", id);

        let response = drive_api::send_with_backoff(&id, || {
            drive_api::client().get(&url).query(&[
                ("fields", FILE_FIELDS),
                ("supportsAllDrives", "true"),
                ("key", api_key.as_str()),
            ])
        })
        .await?;

        let metadata: FileMetadata = response.json().await.map_err(|e| {
            DriveError::Other(format!("Malformed files.get response for '{}': {}", id, e))
        })?;

        Self::from_metadata(metadata, location.clone())
    }

    /// Validates a files.get response into a DriveObject
    pub fn from_metadata(
        metadata: FileMetadata,
        location: DriveLocation,
    ) -> Result<Self, DriveError> {
        // Drive still serves trashed files, but they are deleted for DAILP's purposes
        if metadata.trashed {
            return Err(DriveError::NotFound(format!(
                "'{}' ({}) is in the Drive trash",
                metadata.name, metadata.id
            )));
        }

        let last_edited = Self::parse_time(&metadata.modified_time).ok_or_else(|| {
            DriveError::Other(format!(
                "'{}' has an unreadable modifiedTime '{}'",
                metadata.name, metadata.modified_time
            ))
        })?;

        // An unknown label is treated the same as a missing one so it overwrites
        let doctype = metadata
            .properties
            .get(DOCTYPE_PROPERTY)
            .and_then(|raw| match raw.parse::<DailpDoctype>() {
                Ok(doctype) => Some(doctype),
                Err(e) => {
                    eprintln!("Warning: '{}' has a bad doctype label: {}", metadata.name, e);
                    None
                }
            });

        let last_retrieved = metadata
            .properties
            .get(LAST_RETRIEVED_PROPERTY)
            .and_then(|raw| Self::parse_time(raw));

        Ok(DriveObject {
            id: metadata.id,
            title: metadata.name,
            location,
            mime_type: DriveMimeType::parse(&metadata.mime_type),
            last_edited,
            doctype,
            last_retrieved,
        })
    }

    /// Whether the file changed since its last import 
    pub fn is_outdated(&self) -> bool {
        match self.last_retrieved {
            Some(last_retrieved) => self.last_edited > last_retrieved,
            None => true,
        }
    }

    /// Makes the SheetInput's doctype win over the label on Drive and returns the
    /// change when one happened so it can be reported and pushed back to Drive
    pub fn reconcile_doctype(&mut self, expected: DailpDoctype) -> Option<DoctypeChange> {
        if self.doctype == Some(expected) {
            return None;
        }

        let change = DoctypeChange {
            old: self.doctype,
            new: expected,
        };
        self.doctype = Some(expected);
        Some(change)
    }

    /// Records a successful import and call `push_properties` afterwards to persist it
    pub fn mark_retrieved(&mut self, at: DateTime<Utc>) {
        self.last_retrieved = Some(at);
    }

    /// Writes doctype and last_retrieved back to the Drive file's properties
    /// !!! NOTE: API keys are read-only meaning that this needs an OAuth access
    /// to actually make edits but
    pub async fn push_properties(&self, access_token: &str) -> Result<(), DriveError> {
        let url = format!("https://www.googleapis.com/drive/v3/files/{}", self.id);
        let body = serde_json::json!({ "properties": self.properties() });

        drive_api::send_with_backoff(&self.id, || {
            drive_api::client()
                .patch(&url)
                .query(&[("fields", "id"), ("supportsAllDrives", "true")])
                .bearer_auth(access_token)
                .json(&body)
        })
        .await?;

        Ok(())
    }

    /// Drive properties representing this object's DAILP labels
    pub fn properties(&self) -> HashMap<&'static str, String> {
        let mut properties = HashMap::new();
        if let Some(doctype) = self.doctype {
            properties.insert(DOCTYPE_PROPERTY, doctype.as_label().to_string());
        }
        if let Some(last_retrieved) = self.last_retrieved {
            properties.insert(LAST_RETRIEVED_PROPERTY, last_retrieved.to_rfc3339());
        }
        properties
    }

    /// Parses Drive's RFC 3339 timestamps
    fn parse_time(raw: &str) -> Option<DateTime<Utc>> {
        DateTime::parse_from_rfc3339(raw.trim())
            .ok()
            .map(|time| time.with_timezone(&Utc))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const INDEX_ID: &str = "1sDTRFoJylUqsZlxU57k1Uj8oHhbM3MAzU8sDgTfO7Mk";

    /// Build a files.get response mock from the documentation examples
    fn metadata(properties: &[(&str, &str)]) -> FileMetadata {
        FileMetadata {
            id: INDEX_ID.to_string(),
            name: "DAILP Annotated Texts Index".to_string(),
            mime_type: DriveMimeType::SPREADSHEET.to_string(),
            modified_time: "2025-08-08T12:00:00.000Z".to_string(),
            trashed: false,
            properties: properties
                .iter()
                .map(|(k, v)| (k.to_string(), v.to_string()))
                .collect(),
        }
    }

    fn location() -> DriveLocation {
        DriveLocation::parse(INDEX_ID).unwrap()
    }

    /// Mock response with doctype and last retrieved labels parses with no issues
    #[test]
    fn parses_labeled_metadata() {
        let object = DriveObject::from_metadata(
            metadata(&[
                (DOCTYPE_PROPERTY, "index"),
                (LAST_RETRIEVED_PROPERTY, "2026-04-06T00:00:00Z"),
            ]),
            location(),
        )
        .expect("should parse");

        assert_eq!(object.id, INDEX_ID);
        assert_eq!(object.mime_type, DriveMimeType::Spreadsheet);
        assert_eq!(object.doctype, Some(DailpDoctype::Index));
        assert!(object.last_retrieved.is_some());
        // Edited Aug 2025, retrieved Apr 2026, so it is skipped
        assert!(!object.is_outdated());
    }

    /// Mock response with a document MIME type and no labels
    #[test]
    fn parses_unlabeled_document_metadata() {
        let mut raw = metadata(&[]);
        raw.mime_type = DriveMimeType::DOCUMENT.to_string();
        let object = DriveObject::from_metadata(raw, location()).expect("should parse");

        assert_eq!(object.mime_type, DriveMimeType::Document);
        assert_eq!(object.doctype, None);
        assert_eq!(object.last_retrieved, None);
        // Never imported, so it is always outdated
        assert!(object.is_outdated());
    }

    /// Mock response deserializes from Drive's camelCase JSON
    #[test]
    fn deserializes_files_get_json() {
        let json = r#"{
            "id": "1sDTRFoJylUqsZlxU57k1Uj8oHhbM3MAzU8sDgTfO7Mk",
            "name": "DAILP Annotated Texts Index",
            "mimeType": "application/vnd.google-apps.spreadsheet",
            "modifiedTime": "2025-08-08T12:00:00.000Z"
        }"#;
        let raw: FileMetadata = serde_json::from_str(json).expect("should deserialize");
        assert!(!raw.trashed);
        assert!(raw.properties.is_empty());
        assert!(DriveObject::from_metadata(raw, location()).is_ok());
    }

    /// A trashed file counts as missing
    #[test]
    fn trashed_file_fails_as_not_found() {
        let mut raw = metadata(&[]);
        raw.trashed = true;
        assert!(matches!(
            DriveObject::from_metadata(raw, location()),
            Err(DriveError::NotFound(_))
        ));
    }

    /// Mock response with a broken modifiedTime fails
    #[test]
    fn unreadable_modified_time_fails() {
        let mut raw = metadata(&[]);
        raw.modified_time = "August 8, 2025".to_string();
        assert!(DriveObject::from_metadata(raw, location()).is_err());
    }

    /// Unknown doctype label is treated as missing rather than failing
    #[test]
    fn unknown_doctype_label_is_ignored() {
        let object =
            DriveObject::from_metadata(metadata(&[(DOCTYPE_PROPERTY, "spreadsheet")]), location())
                .expect("should parse");
        assert_eq!(object.doctype, None);
    }

    /// Edits after the last import make the object outdated
    #[test]
    fn edit_after_retrieval_is_outdated() {
        let object = DriveObject::from_metadata(
            metadata(&[(LAST_RETRIEVED_PROPERTY, "2025-01-01T00:00:00Z")]),
            location(),
        )
        .unwrap();
        assert!(object.is_outdated());
    }

    /// A SheetInput doctype that differs from Drive replaces it and is reported
    #[test]
    fn mismatched_doctype_is_updated() {
        let mut object =
            DriveObject::from_metadata(metadata(&[(DOCTYPE_PROPERTY, "toc")]), location()).unwrap();

        let change = object.reconcile_doctype(DailpDoctype::Index);
        assert_eq!(
            change,
            Some(DoctypeChange {
                old: Some(DailpDoctype::Toc),
                new: DailpDoctype::Index
            })
        );
        assert_eq!(object.doctype, Some(DailpDoctype::Index));
        assert_eq!(object.properties()[DOCTYPE_PROPERTY], "index");
    }

    /// Matching SheetInput doctype changes nothing
    #[test]
    fn matching_doctype_is_unchanged() {
        let mut object =
            DriveObject::from_metadata(metadata(&[(DOCTYPE_PROPERTY, "index")]), location()).unwrap();
        assert_eq!(object.reconcile_doctype(DailpDoctype::Index), None);
        assert_eq!(object.doctype, Some(DailpDoctype::Index));
    }

    /// Unlabeled file takes the SheetInput's doctype and reports it as new
    #[test]
    fn unlabeled_doctype_is_filled_in() {
        let mut object = DriveObject::from_metadata(metadata(&[]), location()).unwrap();
        assert_eq!(
            object.reconcile_doctype(DailpDoctype::Index),
            Some(DoctypeChange {
                old: None,
                new: DailpDoctype::Index
            })
        );
    }

    /// Marking retrieved makes the object up to date and writes the property
    #[test]
    fn mark_retrieved_updates_properties() {
        let mut object = DriveObject::from_metadata(metadata(&[]), location()).unwrap();
        object.mark_retrieved(Utc::now());
        assert!(!object.is_outdated());
        assert!(object.properties().contains_key(LAST_RETRIEVED_PROPERTY));
    }
}
