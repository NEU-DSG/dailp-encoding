use dailp::SheetResult;
use serde::Deserialize;

use crate::dailp_doctype::DailpDoctype;
use crate::drive_api::{self, DriveError};
use crate::drive_object::{DriveMimeType, DriveObject};

/// Fields requested from spreadsheets.get, so cell data is not downloaded
const SPREADSHEET_FIELDS: &str = "properties.title,sheets.properties(sheetId,title,index)";

/// Represents one tab of a spreadsheet
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SheetTab {
    // Numeric tab ID
    pub sheet_id: i64,
    // Tab name shown in the Sheets UI 
    pub title: String,
    // Position of the tab, starting at 0
    pub index: i64,
}

/// Represents a Google Drive Spreadsheet with a required doctype, ready to be
/// delegated to the matching sheet parser
#[derive(Debug, Clone, PartialEq)]
pub struct DriveSpreadsheet {
    // Bare Drive ID
    pub id: String, 
    // Spreadsheet title from Sheets API
    pub title: String, 
    // Doctype the DriveObject resolved to
    pub doctype: DailpDoctype, 
    // Tabs in display order
    pub sheets: Vec<SheetTab>, 
    // DriveObject this spreadsheet was created from
    pub object: DriveObject, 
}

/// Represents the raw spreadsheets.get response body
#[derive(Debug, Deserialize)]
pub struct SpreadsheetResponse {
    pub properties: SpreadsheetProperties,
    #[serde(default)]
    pub sheets: Vec<SheetEntry>,
}

/// Represents the "properties" object of a spreadsheets.get response
#[derive(Debug, Deserialize)]
pub struct SpreadsheetProperties {
    pub title: String,
}

/// Represents one entry of the "sheets" list of a spreadsheets.get response
#[derive(Debug, Deserialize)]
pub struct SheetEntry {
    pub properties: SheetEntryProperties,
}

/// Represents the "properties" object of one "sheets" entry
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SheetEntryProperties {
    #[serde(default)]
    pub sheet_id: i64,
    pub title: String,
    #[serde(default)]
    pub index: i64,
}

/// Represents the operations performed on a DriveSpreadsheet
impl DriveSpreadsheet {
    /// Calls Sheets API spreadsheets.get for the object. Fails before any call
    /// if the object is not a Google Sheet or has no doctype
    pub async fn try_from_drive_object(object: &DriveObject) -> Result<Self, DriveError> {
        Self::validate(object)?;

        let api_key = drive_api::api_key()?;
        let url = format!("https://sheets.googleapis.com/v4/spreadsheets/{}", object.id);

        let response = drive_api::send_with_backoff(&object.id, || {
            drive_api::client()
                .get(&url)
                .query(&[("fields", SPREADSHEET_FIELDS), ("key", api_key.as_str())])
        })
        .await?;

        let body: SpreadsheetResponse = response.json().await.map_err(|e| {
            DriveError::Other(format!(
                "Malformed spreadsheets.get response for '{}': {}",
                object.id, e
            ))
        })?;

        Self::from_response(object, body)
    }

    /// Checks the object can become a spreadsheet, returning its doctype
    pub fn validate(object: &DriveObject) -> Result<DailpDoctype, DriveError> {
        if object.mime_type != DriveMimeType::Spreadsheet {
            return Err(DriveError::WrongMimeType {
                expected: DriveMimeType::SPREADSHEET.to_string(),
                found: object.mime_type.as_str().to_string(),
            });
        }

        object.doctype.ok_or(DriveError::MissingDoctype)
    }

    /// Builds a DriveSpreadsheet from a spreadsheets.get response and splits from
    /// `try_from_drive_object` so it can be tested without network access
    pub fn from_response(
        object: &DriveObject,
        response: SpreadsheetResponse,
    ) -> Result<Self, DriveError> {
        let doctype = Self::validate(object)?;

        let mut sheets: Vec<SheetTab> = response
            .sheets
            .into_iter()
            .map(|entry| SheetTab {
                sheet_id: entry.properties.sheet_id,
                title: entry.properties.title,
                index: entry.properties.index,
            })
            .collect();
        sheets.sort_by_key(|tab| tab.index);

        if sheets.is_empty() {
            return Err(DriveError::Other(format!(
                "Spreadsheet '{}' has no tabs",
                response.properties.title
            )));
        }

        Ok(DriveSpreadsheet {
            id: object.id.clone(),
            title: response.properties.title,
            doctype,
            sheets,
            object: object.clone(),
        })
    }

    /// Whether a tab with this exact name exists
    pub fn has_tab(&self, name: &str) -> bool {
        self.sheets.iter().any(|tab| tab.title == name)
    }

    /// Reads the cell values of one tab, or of the first tab when `tab` is
    /// None and fails if the tab is not part of this spreadsheet
    pub async fn values(&self, tab: Option<&str>) -> Result<Vec<Vec<String>>, anyhow::Error> {
        if let Some(name) = tab {
            if !self.has_tab(name) {
                return Err(anyhow::anyhow!(
                    "Spreadsheet '{}' has no tab named '{}'",
                    self.title,
                    name
                ));
            }
        }

        Ok(SheetResult::from_sheet(&self.id, tab).await?.values)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::drive_location::DriveLocation;
    use dailp::chrono::Utc;

    const INDEX_ID: &str = "1sDTRFoJylUqsZlxU57k1Uj8oHhbM3MAzU8sDgTfO7Mk";

    /// Build a DriveObject mock from the documentation examples
    fn object(mime_type: DriveMimeType, doctype: Option<DailpDoctype>) -> DriveObject {
        DriveObject {
            id: INDEX_ID.to_string(),
            title: "DAILP Annotated Texts Index".to_string(),
            location: DriveLocation::parse(INDEX_ID).unwrap(),
            mime_type,
            last_edited: Utc::now(),
            doctype,
            last_retrieved: None,
        }
    }

    /// Build a spreadsheets.get response mock from JSON
    fn response(json: &str) -> SpreadsheetResponse {
        serde_json::from_str(json).expect("mock should deserialize")
    }

    /// Mock response parsed with no issues, tabs sorted by index
    #[test]
    fn parses_valid_response() {
        let spreadsheet = DriveSpreadsheet::from_response(
            &object(DriveMimeType::Spreadsheet, Some(DailpDoctype::Document)),
            response(
                r#"{
                    "properties": {"title": "EFN7--Funeral notice for a child of Diyohli"},
                    "sheets": [
                        {"properties": {"sheetId": 1675071388, "title": "Metadata", "index": 1}},
                        {"properties": {"sheetId": 0, "title": "Page 1", "index": 0}}
                    ]
                }"#,
            ),
        )
        .expect("should parse");

        assert_eq!(spreadsheet.doctype, DailpDoctype::Document);
        assert_eq!(spreadsheet.sheets[0].title, "Page 1");
        assert!(spreadsheet.has_tab("Metadata"));
        assert!(!spreadsheet.has_tab("References"));
    }

    /// Test 3.1: a DriveObject without a doctype must fail
    #[test]
    fn object_without_doctype_fails() {
        assert_eq!(
            DriveSpreadsheet::validate(&object(DriveMimeType::Spreadsheet, None)),
            Err(DriveError::MissingDoctype)
        );
    }

    /// A Google Doc cannot become a spreadsheet
    #[test]
    fn document_mime_type_fails() {
        assert!(matches!(
            DriveSpreadsheet::validate(&object(DriveMimeType::Document, Some(DailpDoctype::Index))),
            Err(DriveError::WrongMimeType { .. })
        ));
    }

    /// Uploaded .xlsx files are not readable through the Sheets API
    #[test]
    fn uploaded_excel_file_fails() {
        let xlsx = DriveMimeType::parse(
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        );
        assert!(DriveSpreadsheet::validate(&object(xlsx, Some(DailpDoctype::Index))).is_err());
    }

    /// Mock response without any tabs fails
    #[test]
    fn response_without_tabs_fails() {
        assert!(DriveSpreadsheet::from_response(
            &object(DriveMimeType::Spreadsheet, Some(DailpDoctype::Index)),
            response(r#"{"properties": {"title": "Empty"}}"#),
        )
        .is_err());
    }
}
