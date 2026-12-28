use std::collections::HashMap;

/// Represents one validated row of the Index Sheet from Vec<Vec<String input>
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Index_Row {
    // MSID of document from column "Ms. ID"
    pub msid: String,
    // Title from column "Title"
    pub title: String,
    // Optional URL of Drive folder for associated doc from column "DAILP Folder"
    pub dailp_folder: Option<String>,
    // List of translators from column "Translators"
    pub translators: Vec<String>,
    // List of status with line breaks from column "Status"
    pub status: Vec<String>,
    // List of annotars for each name from column "Annotators"
    pub annotators: Vec<String>,
    // Optional link to document from Beinecke Rare Book and Manuscript Library from column "Beinecke record link"
    pub beinecke_record_link: Option<String>,
    // Optional file name of ms word doc from column "Translation file name (MS Word doc)"
    pub translation_file_name: Option<String>,
    // from column "Transcribe@Yale link"
    pub transcribe_yale_link: Option<String>,
    // Optional field regarding from colum "Note"
    pub note: Option<String>,
    // from column "OID #"
    pub oid: Option<String>,
    // URL of Drive spreadsheet for document's annotation from column "Annotation Sheet"
    pub annotation_sheet_link: Option<String>,
    // Title of the parent section this row belongs to, from the header row above it
    pub parent_title: String,
    // row number from spreadsheet for error messages
    pub row_number: usize,
}

/// Represents a parsed index sheet between Google API call and the Rust backend
#[derive(Debug, Clone)]
pub struct Index_Sheet {
    pub rows: Vec<Index_Row>,
    // Rows left out because another row uses the same MSID. Every copy is left
    // out, since there's no way to tell which row is correct
    pub duplicate_rows: Vec<Index_Row>,
}

/// Index Sheets have two types of rows (section header rows and the actual chapter),
/// thus, this enum distinguishes between the two to skip them
enum IndexRowKind {
    SectionHeader(String),
    Document(Vec<String>),
}

/// Represents the operations performed on 
impl Index_Sheet {
    /// Parses the provided spreadsheet output to a parsed Index_sheet
    pub fn from_spreadsheet(rows: Vec<Vec<String>>) -> Result<Self, anyhow::Error> {
        if rows.is_empty() {
            return Err(anyhow::anyhow!("Index sheet has no rows"));
        }

        let mut index_rows = Vec::new();
        let mut current_section: Option<String> = None;

        for (offset, raw_row) in rows.into_iter().skip(1).enumerate() {
            // Skipped row 1, and rows are 1-indexed in the spreadsheet
            let row_number = offset + 2;

            match Self::classify_row(&raw_row, row_number)? {
                IndexRowKind::SectionHeader(title) => {
                    current_section = Some(title);
                    continue;
                }

                IndexRowKind::Document(raw_row) => {
                    // Throw if document with no currect section found
                    let section_title = current_section.clone().ok_or_else(|| {
                        anyhow::anyhow!(
                            "Row {} has document data before any section header",
                            row_number
                        )
                    })?;

                    index_rows.push(Index_Row::from_row(raw_row, row_number, section_title)?);
                }
            }
        }

        // Throw if no documents
        if index_rows.is_empty() {
            return Err(anyhow::anyhow!("Index sheet has no document rows"));
        }

        // Duplicate MSIDs fail only those documents (test 4.2), not the whole index
        let (rows, duplicate_rows) = Self::split_duplicate_msids(index_rows);

        Ok(Index_Sheet {
            rows,
            duplicate_rows,
        })
    }

    /// Determins if the row is an actual document or the header
    pub fn classify_row(
        raw_row: &[String],
        row_number: usize,
    ) -> Result<IndexRowKind, anyhow::Error> {
        let msid_is_blank = raw_row.first().map_or(true, |cell| cell.trim().is_empty());

        if !msid_is_blank {
            return Ok(IndexRowKind::Document(raw_row.to_vec()));
        }

        let title = raw_row.get(1).map(|cell| cell.trim()).unwrap_or("");

        // Return title as header if title with no information after
        if !title.is_empty() && raw_row.iter().skip(2).all(|cell| cell.trim().is_empty()) {
            return Ok(IndexRowKind::SectionHeader(title.to_string()));
        }

        Err(anyhow::anyhow!("Row {} has a blank msid", row_number))
    }

    /// Separates rows whose MSID is used by more than one row
    fn split_duplicate_msids(rows: Vec<Index_Row>) -> (Vec<Index_Row>, Vec<Index_Row>) {
        let mut counts: HashMap<String, usize> = HashMap::new();
        for row in &rows {
            *counts.entry(row.msid.clone()).or_insert(0) += 1;
        }
        rows.into_iter().partition(|row| counts[&row.msid] == 1)
    }
}

/// Represents the operations of parsing on row into the shape of a index row
impl Index_Row {
    /// Builds an Index_row from the raw sheet data Vec<String>
    fn from_row(
        raw_row: Vec<String>,
        row_number: usize,
        parent_title: String,
    ) -> Result<Self, anyhow::Error> {
        // Check if has data, then extrapolate and package into index row type
        if raw_row.is_empty() {
            return Err(anyhow::anyhow!("Row {} has no columns", row_number));
        }

        let mut cols = raw_row.into_iter();

        let msid = cols.next().unwrap_or_default();
        if msid.trim().is_empty() {
            return Err(anyhow::anyhow!("Row {} is missing an Ms. ID", row_number));
        }
        let msid = msid.trim().to_string();

        let title = cols.next().unwrap_or_default();
        if title.trim().is_empty() {
            return Err(anyhow::anyhow!("Row {} is missing a Title", row_number));
        }
        let title = title.trim().to_string();

        // Optional, over half of the real index rows leave this blank
        let dailp_folder = cols
            .next()
            .filter(|raw| !raw.trim().is_empty())
            .map(|raw| raw.trim().to_string());

        let translators = cols
            .next()
            .map(|raw| Self::split_lines(&raw))
            .unwrap_or_default();

        let status = cols
            .next()
            .map(|raw| Self::split_lines(&raw))
            .unwrap_or_default();

        let annotators = cols
            .next()
            .map(|raw| Self::split_lines(&raw))
            .unwrap_or_default();

        // Optional, over half of the real index rows leave this blank
        let beinecke_record_link = cols
            .next()
            .filter(|raw| !raw.trim().is_empty())
            .map(|raw| raw.trim().to_string());

        let translation_file_name = cols
            .next()
            .filter(|raw| !raw.trim().is_empty())
            .map(|raw| raw.trim().to_string());

        let transcribe_yale_link = cols
            .next()
            .filter(|raw| !raw.trim().is_empty())
            .map(|raw| raw.trim().to_string());

        let note = cols
            .next()
            .filter(|raw| !raw.trim().is_empty())
            .map(|raw| raw.trim().to_string());

        let oid = cols
            .next()
            .filter(|raw| !raw.trim().is_empty())
            .map(|raw| raw.trim().to_string());

        let annotation_sheet_link = cols
            .next()
            .filter(|raw| !raw.trim().is_empty())
            .map(|raw| raw.trim().to_string());

        Ok(Index_Row {
            msid,
            title,
            dailp_folder,
            translators,
            status,
            annotators,
            beinecke_record_link,
            translation_file_name,
            transcribe_yale_link,
            note,
            oid,
            annotation_sheet_link,
            parent_title,
            row_number,
        })
    }

    fn split_lines(raw: &str) -> Vec<String> {
        raw.split('\n')
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Build Vec<Vec<String>> mock from examples to test
    fn rows(data: &[&[&str]]) -> Vec<Vec<String>> {
        data.iter()
            .map(|row| row.iter().map(|c| c.to_string()).collect())
            .collect()
    }

    /// Mock sheet parsed with no issues
    #[test]
    fn parses_valid_sheet() {
        let sheet = rows(&[
            &[
                "Ms. ID",
                "Title",
                "DAILP Folder",
                "Translators",
                "Status",
                "Annotators",
                "Beinecke record link",
                "Translation file name (MS Word doc)",
                "Transcribe@Yale link",
                "Note",
                "OID #",
                "Annotation Sheet",
            ],
            &["", "Echota Funeral Notices", "", "", "", "", "", "", "", "", "", ""],
            &[
                "EFN1",
                "Funeral notice for Vwodi Aditasgi",
                "https://drive.google.com/drive/folders/16HWpdWZ9n1-68vw5O1hSBCKN1-mcmD7H?usp=sharing",
                "Proctor, Clara\nKilpatrick, Jack",
                "Translated \nTranscribed \nAnnotated",
                "Jeffrey Bourns",
                "https://brbl-dl.library.yale.edu/vufind/Record/4128646",
                "",
                "http://transcribe.library.yale.edu/projects/transcribe/696/1060",
                "Transcribe@Yale has Syllabary transcription",
                "OID   15491744",
                "https://docs.google.com/spreadsheets/d/1JrDfU2RMJfwWiP03VzwKt8DIk1I_Xb7glEZV3ZNdwls/edit",
            ],
            &[
                "EFN2",
                "Funeral notice for a child of Igaka'la",
                "https://drive.google.com/drive/folders/1H9lf2xBIk-4I23NMxZyesc8peTgS1WDW?usp=sharing",
                "Proctor, Clara\nKilpatrick, Jack",
                "Translated \nTranscribed \nAnnotated",
                "Jeffrey Bourns",
                "https://brbl-dl.library.yale.edu/vufind/Record/4128647",
                "",
                "http://transcribe.library.yale.edu/projects/transcribe/697/1064",
                "Transcribe@Yale has Syllabary transcription",
                "OID   15491745",
                "",
            ],
        ]);

        let index = Index_Sheet::from_spreadsheet(sheet).expect("should parse");
        assert_eq!(index.rows.len(), 2);
        assert_eq!(index.rows[0].msid, "EFN1");
        assert_eq!(index.rows[0].parent_title, "Echota Funeral Notices");
        assert_eq!(
            index.rows[0].translators,
            vec!["Proctor, Clara", "Kilpatrick, Jack"]
        );
        assert_eq!(
            index.rows[0].status,
            vec!["Translated", "Transcribed", "Annotated"]
        );
        assert_eq!(index.rows[0].translation_file_name, None);
        assert_eq!(
            index.rows[0].annotation_sheet_link.as_deref(),
            Some("https://docs.google.com/spreadsheets/d/1JrDfU2RMJfwWiP03VzwKt8DIk1I_Xb7glEZV3ZNdwls/edit")
        );

        assert_eq!(index.rows[1].msid, "EFN2");
        assert_eq!(index.rows[1].annotation_sheet_link, None);
        assert_eq!(index.rows[1].oid.as_deref(), Some("OID   15491745"));
    }

    /// Mock row shaped like WJ48 "The Bible", which has no folder or Beinecke link
    #[test]
    fn parses_row_without_folder_or_beinecke_link() {
        let sheet = rows(&[
            &["Ms. ID", "Title", "DAILP Folder"],
            &["", "Willie Jumper Stories", ""],
            &[
                "WJ48", "The Bible", "", "", "", "", "", "", "", "", "",
                "https://docs.google.com/spreadsheets/d/1abcdefghijklmnopqrstuvwxyz/edit",
            ],
        ]);
        let index = Index_Sheet::from_spreadsheet(sheet).expect("should parse");
        assert_eq!(index.rows[0].dailp_folder, None);
        assert_eq!(index.rows[0].beinecke_record_link, None);
        assert!(index.rows[0].annotation_sheet_link.is_some());
    }

    /// Test 4.2: rows sharing an MSID fail, the rest of the index still parses
    #[test]
    fn duplicate_msids_fail_only_those_rows() {
        let sheet = rows(&[
            &["Ms. ID", "Title", "DAILP Folder"],
            &["", "Willie Jumper Stories", ""],
            &["WJ2", "Old Steve Rounder"],
            &["WJ1", "Story of Sam Jumper"],
            &["WJ2", "Story of Peggie Campbell"],
        ]);
        let index = Index_Sheet::from_spreadsheet(sheet).expect("should parse");
        assert_eq!(index.rows.len(), 1);
        assert_eq!(index.rows[0].msid, "WJ1");
        assert_eq!(index.duplicate_rows.len(), 2);
    }

    /// Mock sheet empty
    #[test]
    fn parsing_an_empty_sheet_fails() {
        let sheet = rows(&[]);
        assert!(Index_Sheet::from_spreadsheet(sheet).is_err());
    }

    /// Mock sheet missing an msid
    #[test]
    fn parsing_with_missing_msid_fails() {
        let sheet = rows(&[
            &["Ms. ID", "Title", "DAILP Folder"],
            &["", "Echota Funeral Notices", ""],
            &[
                "",
                "Funeral notice for Vwodi Aditasgi",
                "https://drive.google.com/...",
            ],
        ]);
        assert!(Index_Sheet::from_spreadsheet(sheet).is_err());
    }

    /// Mock sheet with document before headers
    #[test]
    fn parsing_before_any_section_header_fails() {
        let sheet = rows(&[
            &["Ms. ID", "Title", "DAILP Folder"],
            &[
                "EFN1",
                "Funeral notice for Vwodi Aditasgi",
                "https://drive.google.com/...",
            ],
        ]);
        assert!(Index_Sheet::from_spreadsheet(sheet).is_err());
    }

    /// Mock sheet missing a few needed fields
    #[test]
    fn parsing_with_missing_required_field_fails() {
        let sheet = rows(&[
            &["Ms. ID", "Title", "DAILP Folder"],
            &["", "Echota Funeral Notices", ""],
            &["EFN1", "", "https://drive.google.com/..."],
        ]);
        assert!(Index_Sheet::from_spreadsheet(sheet).is_err());
    }
}