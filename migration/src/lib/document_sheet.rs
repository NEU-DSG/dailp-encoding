use std::collections::HashMap;

use dailp::chrono::NaiveDate;
use dailp::{
    AnnotatedSeg, Contributor, ContributorRole, Database, Date, DocumentMetadata, IiifImages,
    SheetResult, SourceAttribution, Translation, Uuid,
};

use crate::audio::AudioRes;
use crate::drive_spreadsheet::{DriveSpreadsheet, SheetTab};
use crate::spreadsheets::{AnnotatedLine, SheetInterpretation};

/// Tab holding a Document Sheet's metadata
pub const METADATA_TAB: &str = "Metadata";

/// Tabs that never hold annotation pages which compared are lowercase
const NON_PAGE_TABS: [&str; 3] = ["metadata", "references", "invalid references"];

/// Roles dailp::ContributorRole accepts to panic on non recognized ones
const VALID_ROLES: [&str; 6] = [
    "transcriber",
    "translator",
    "annotator",
    "culturaladvisor",
    "author",
    "editor",
];
/// Metadata labels this parser reads in lowercase
const KNOWN_LABELS: [&str; 13] = [
    "document id",
    "genre",
    "source text",
    "title",
    "page # in source text",
    "pages",
    "translations",
    "image source id",
    "image oids",
    "date",
    "contributors",
    "source attribution",
    "audio",
];

/// Represents one labeled row of the Metadata tab and the unlabeled rows under it
#[derive(Debug, Clone, Default)]
struct LabeledField {
    values: Vec<String>, // Trimmed cells after the label
    continuation: Vec<Vec<String>>, // Unlabeled rows under the label
    row_number: usize, // Sheet row of the label saved for error messages
}

/// Represents the validated Metadata tab of a Document Sheet
#[derive(Debug, Clone)]
pub struct MetadataSheet {
    pub document_id: String, // Short name from column "Document ID"
    pub title: String, // Title from column "Title"
    pub genre: Option<String>, // Genre from column  "Genre"
    pub source_text: Option<String>, // Collection name from column "Source Text"
    pub page_count: Option<usize>, // Number of pages from column "Pages"
    pub translation_link: Option<String>, // Raw cell from column "Translations"
    pub image_source: Option<String>, // Lowercase from column "Image Source ID"
    pub image_ids: Vec<String>, // Image id from column "Image OIDs"
    pub date: Option<Date>, // date of document from column "Date"
    pub contributors: Vec<Contributor>, // Paired contirbutor and role from column "Contributors"
    pub sources: Vec<SourceAttribution>, // Paired source and link from column "Source Attribution" 
    pub audio: Option<(String, Option<String>)>, // Audio key from column "Audio" and optional annotation key
}

/// Represents the operations performed on the MetadataSheet from spreadsheets
impl MetadataSheet {
    /// Parses the raw Metadata tab rows into a validated `MetadataSheet`
    pub fn from_rows(rows: Vec<Vec<String>>) -> Result<Self, anyhow::Error> {
        let fields = Self::collect_fields(rows)?;
        if fields.is_empty() {
            return Err(anyhow::anyhow!("Metadata tab has no labeled rows"));
        }

        let first = |key: &str| {
            fields
                .get(key)
                .and_then(|field| field.values.first())
                .filter(|value| !value.is_empty())
                .cloned()
        };
        let required = |key: &str, label: &str| {
            first(key).ok_or_else(|| anyhow::anyhow!("Missing required field '{}'", label))
        };

        let document_id = required("document id", "Document ID")?;
        let title = required("title", "Title")?;

        let page_count = match first("pages") {
            Some(raw) => Some(raw.parse::<usize>().map_err(|_| {
                anyhow::anyhow!("'Pages' must be a whole number, found '{}'", raw)
            })?),
            None => None,
        };

        let date = match first("date") {
            Some(raw) => Some(Date::new(
                NaiveDate::parse_from_str(&raw, "%Y-%m-%d").map_err(|_| {
                    anyhow::anyhow!("'Date' must be written as YYYY-MM-DD, found '{}'", raw)
                })?,
            )),
            None => None,
        };

        let image_ids = fields
            .get("image oids")
            .map(|field| {
                field
                    .values
                    .iter()
                    .filter(|id| !id.is_empty())
                    .cloned()
                    .collect()
            })
            .unwrap_or_default();

        let audio = first("audio").map(|key| {
            let annotation = fields
                .get("audio")
                .and_then(|field| field.values.get(1))
                .filter(|value| !value.is_empty())
                .cloned();
            (key, annotation)
        });

        Ok(MetadataSheet {
            document_id,
            title,
            genre: first("genre"),
            source_text: first("source text"),
            page_count,
            translation_link: first("translations"),
            image_source: first("image source id").map(|source| source.to_ascii_lowercase()),
            image_ids,
            date,
            contributors: Self::parse_contributors(fields.get("contributors"))?,
            sources: Self::parse_sources(fields.get("source attribution")),
            audio,
        })
    }

    /// Groups rows by their label in column A and fails if a label appears twice
    fn collect_fields(rows: Vec<Vec<String>>) -> Result<HashMap<String, LabeledField>, anyhow::Error> {
        let mut fields: HashMap<String, LabeledField> = HashMap::new();
        let mut current: Option<String> = None;

        for (offset, row) in rows.into_iter().enumerate() {
            let row_number = offset + 1; // rows are 1-indexed in the spreadsheet
            let label = row
                .first()
                .map(|cell| cell.trim().to_ascii_lowercase())
                .unwrap_or_default();
            let values: Vec<String> = row.iter().skip(1).map(|cell| cell.trim().to_string()).collect();

            if label.is_empty() {
                // Fully blank row
                if values.iter().all(|value| value.is_empty()) {
                    continue;
                }

                let key = current.as_ref().ok_or_else(|| {
                    anyhow::anyhow!("Metadata row {} has values but no label above it", row_number)
                })?;
                fields.get_mut(key).unwrap().continuation.push(values);
                continue;
            }

            let key = Self::canonical_label(&label);
            if !KNOWN_LABELS.contains(&key.as_str()) {
                eprintln!("Warning: ignoring unknown metadata label '{}' (row {})", label, row_number);
            }

            if let Some(existing) = fields.get(&key) {
                return Err(anyhow::anyhow!(
                    "Metadata row {} repeats the '{}' field from row {}",
                    row_number,
                    label,
                    existing.row_number
                ));
            }

            fields.insert(
                key.clone(),
                LabeledField {
                    values,
                    continuation: Vec::new(),
                    row_number,
                },
            );
            current = Some(key);
        }

        Ok(fields)
    }

    /// Maps label spellings found in real sheets to one name
    fn canonical_label(label: &str) -> String {
        match label {
            "id" => "document id",
            "translation" => "translations",
            "image ids" => "image oids",
            other => other,
        }
        .to_string()
    }

    /// Pairs each name in the "Contributors" row with the role under it
    fn parse_contributors(field: Option<&LabeledField>) -> Result<Vec<Contributor>, anyhow::Error> {
        let Some(field) = field else {
            return Ok(Vec::new());
        };
        let roles = field.continuation.first().cloned().unwrap_or_default();
        let count = field.values.len().max(roles.len());

        let mut contributors = Vec::new();
        for index in 0..count {
            let name = field.values.get(index).cloned().unwrap_or_default();
            let role = roles.get(index).cloned().unwrap_or_default();

            if name.is_empty() {
                if !role.is_empty() {
                    eprintln!("Warning: ignoring contributor role '{}' with no name", role);
                }
                continue;
            }

            let normalized: String = role.to_lowercase().split_whitespace().collect();
            let role = if normalized.is_empty() {
                None
            } else if VALID_ROLES.contains(&normalized.as_str()) {
                Some(ContributorRole::from(normalized))
            } else {
                return Err(anyhow::anyhow!(
                    "Contributor '{}' has unknown role '{}', expected one of: {}",
                    name,
                    role,
                    VALID_ROLES.join(", ")
                ));
            };

            contributors.push(Contributor {
                id: Uuid::new_v4(),
                name,
                role,
            });
        }

        Ok(contributors)
    }

    /// Pairs each name in the "Source Attribution" row with the link under it
    fn parse_sources(field: Option<&LabeledField>) -> Vec<SourceAttribution> {
        let Some(field) = field else {
            return Vec::new();
        };
        let links = field.continuation.first().cloned().unwrap_or_default();
        let count = field.values.len().max(links.len());

        (0..count)
            .map(|index| SourceAttribution {
                name: field.values.get(index).cloned().unwrap_or_default(),
                link: links.get(index).cloned().unwrap_or_default(),
            })
            .filter(|source| !source.name.is_empty() || !source.link.is_empty())
            .collect()
    }
}

/// Represents one Document Sheet which is its validated metadata and the raw rows of
/// each annotation page
#[derive(Debug, Clone)]
pub struct DocumentSheet {
    pub metadata: MetadataSheet,
    pub pages: Vec<Vec<Vec<String>>>,
}

/// Represents the operations performed on the DocumentSheet from spreadsheets
impl DocumentSheet {
    /// Reads the Metadata tab and every page tab of a Document Sheet
    pub async fn fetch(spreadsheet: &DriveSpreadsheet) -> Result<Self, anyhow::Error> {
        if !spreadsheet.has_tab(METADATA_TAB) {
            return Err(anyhow::anyhow!("Missing '{}' tab", METADATA_TAB));
        }

        let metadata_rows = spreadsheet.values(Some(METADATA_TAB)).await?;

        let mut pages = Vec::new();
        for tab in page_tabs(&spreadsheet.sheets)? {
            pages.push(spreadsheet.values(tab.as_deref()).await?);
        }

        Self::from_tabs(metadata_rows, pages)
    }

    /// Validates already-read tabs into a DocumentSheet
    pub fn from_tabs(
        metadata_rows: Vec<Vec<String>>,
        pages: Vec<Vec<Vec<String>>>,
    ) -> Result<Self, anyhow::Error> {
        let metadata = MetadataSheet::from_rows(metadata_rows)?;

        if pages.is_empty() {
            return Err(anyhow::anyhow!("No page tabs found"));
        }

        if let Some(count) = metadata.page_count {
            if count != pages.len() {
                eprintln!(
                    "Warning: '{}' says {} pages in its Metadata tab but has {} page tabs",
                    metadata.document_id,
                    count,
                    pages.len()
                );
            }
        }

        Ok(DocumentSheet { metadata, pages })
    }

    /// Builds the dailp metadata from sheet
    pub async fn into_metadata(
        &self,
        translation: Option<Translation>,
        db: Option<&Database>,
        order_index: i64,
    ) -> Result<DocumentMetadata, anyhow::Error> {
        let meta = &self.metadata;

        let page_images = match (db, &meta.image_source) {
            (Some(db), Some(source)) if !meta.image_ids.is_empty() => {
                let found = db.image_source_by_title(source).await?.ok_or_else(|| {
                    anyhow::anyhow!("Image source '{}' is not in the database", source)
                })?;
                Some(IiifImages {
                    source: found.id,
                    ids: meta.image_ids.clone(),
                })
            }
            _ => None,
        };

        let audio_recording = match &meta.audio {
            Some((key, annotation)) => Some(
                AudioRes::new(key, annotation.as_ref())
                    .await
                    .map_err(|e| anyhow::anyhow!("Failed to fetch audio '{}': {}", key, e))?
                    .into_document_audio(),
            ),
            None => None,
        };

        Ok(DocumentMetadata {
            id: Default::default(),
            short_name: meta.document_id.clone(),
            title: meta.title.clone(),
            sources: meta.sources.clone(),
            collection: meta.source_text.clone(),
            contributors: Some(meta.contributors.clone()),
            genre_id: None,
            keywords_ids: None,
            languages_ids: None,
            subject_headings_ids: None,
            spatial_coverage_ids: None,
            creators_ids: Some(Vec::new()),
            format_id: None,
            translation,
            page_images,
            date: meta.date.clone(),
            is_reference: false,
            audio_recording,
            order_index,
        })
    }

    /// Parses every page into annotated segments
    pub fn into_segments(
        &self,
        meta: &DocumentMetadata,
    ) -> Result<Vec<Vec<Vec<AnnotatedSeg>>>, anyhow::Error> {
        let parse = || -> Result<Vec<Vec<Vec<AnnotatedSeg>>>, anyhow::Error> {
            let mut all_lines = Vec::new();

            for (index, rows) in self.pages.iter().enumerate() {
                let mut lines = SheetInterpretation {
                    sheet: SheetResult {
                        values: rows.clone(),
                    },
                }
                .split_into_lines()
                .map_err(|e| anyhow::anyhow!("Page {}: {}", index + 1, e))?;

                // Marks the page break between this page and the next
                let last = lines
                    .last_mut()
                    .ok_or_else(|| anyhow::anyhow!("Page {} has no annotation lines", index + 1))?;
                last.ends_page = true;

                all_lines.append(&mut lines);
            }

            let annotated = AnnotatedLine::many_from_semantic(&all_lines, meta)?;
            Ok(AnnotatedLine::lines_into_segments(annotated, &meta.id, &meta.date))
        };

        std::panic::catch_unwind(std::panic::AssertUnwindSafe(parse)).unwrap_or_else(|panic| {
            let message = panic
                .downcast_ref::<String>()
                .cloned()
                .or_else(|| panic.downcast_ref::<&str>().map(|s| s.to_string()))
                .unwrap_or_else(|| "unknown panic".to_string());
            Err(anyhow::anyhow!("Annotation parser crashed: {}", message))
        })
    }
}

/// Picks the tabs holding annotation pages with the following:
/// 1. Returns "Page N" tabs in number order
/// 2. None for "the first tab" when the sheet has a single page under another name
pub fn page_tabs(tabs: &[SheetTab]) -> Result<Vec<Option<String>>, anyhow::Error> {
    let page_pattern = regex::Regex::new(r"(?i)^\s*page\s*(\d+)\s*$").unwrap();

    let mut numbered: Vec<(u32, &str)> = tabs
        .iter()
        .filter_map(|tab| {
            let number = page_pattern.captures(&tab.title)?.get(1)?.as_str().parse().ok()?;
            Some((number, tab.title.as_str()))
        })
        .collect();
    numbered.sort_by_key(|(number, _)| *number);

    if !numbered.is_empty() {
        if let Some(pair) = numbered.windows(2).find(|pair| pair[0].0 == pair[1].0) {
            return Err(anyhow::anyhow!(
                "Tabs '{}' and '{}' are both page {}",
                pair[0].1,
                pair[1].1,
                pair[0].0
            ));
        }
        return Ok(numbered.into_iter().map(|(_, title)| Some(title.to_string())).collect());
    }

    // Single page stored in the first tab
    let first = tabs.iter().min_by_key(|tab| tab.index);
    match first {
        Some(tab) if !NON_PAGE_TABS.contains(&tab.title.trim().to_ascii_lowercase().as_str()) => {
            Ok(vec![None])
        }
        _ => Err(anyhow::anyhow!("No page tabs found")),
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

    /// Build tab list mock from titles in display order
    fn tabs(titles: &[&str]) -> Vec<SheetTab> {
        titles
            .iter()
            .enumerate()
            .map(|(index, title)| SheetTab {
                sheet_id: index as i64,
                title: title.to_string(),
                index: index as i64,
            })
            .collect()
    }

    /// Metadata tab shaped exactly like EFN7, which has 15 rows and no creators row
    fn efn7_metadata() -> Vec<Vec<String>> {
        rows(&[
            &["Document ID", "EFN7"],
            &["Genre", "Funeral Notice"],
            &["Source Text", "Echota Funeral Notices"],
            &["Title", "Funeral notice for a child of Diyohli"],
            &["Page # in Source Text", "7"],
            &["Pages", "1"],
            &["Translations", "https://docs.google.com/document/d/15HulAbCdEfGhIjKlMnOp/edit"],
            &["Image Source ID", "beinecke"],
            &["Image OIDs", "15492126"],
            &["Date", "1930-04-26"],
            &["Contributors", "Clara Proctor", "Opal Foreman", "Jeffrey Bourns"],
            &["", "Translator", "Translator", "Annotator"],
            &["Source Attribution", "Beinecke Rare Book and Manuscript Library"],
            &["", "https://brbl-dl.library.yale.edu/vufind/Record/4128652"],
            &["Audio", ""],
        ])
    }

    /// Mock metadata parsed with no issues
    #[test]
    fn parses_real_metadata_shape() {
        let meta = MetadataSheet::from_rows(efn7_metadata()).expect("should parse");
        assert_eq!(meta.document_id, "EFN7");
        assert_eq!(meta.title, "Funeral notice for a child of Diyohli");
        assert_eq!(meta.source_text.as_deref(), Some("Echota Funeral Notices"));
        assert_eq!(meta.page_count, Some(1));
        assert_eq!(meta.image_source.as_deref(), Some("beinecke"));
        assert_eq!(meta.image_ids, vec!["15492126"]);
        assert!(meta.date.is_some());
        assert_eq!(meta.contributors.len(), 3);
        assert_eq!(meta.contributors[2].name, "Jeffrey Bourns");
        assert_eq!(meta.sources.len(), 1);
        assert!(meta.sources[0].link.contains("brbl-dl"));
        assert_eq!(meta.audio, None);
    }

    /// Mock metadata using the "id" spelling found in WJIFC
    #[test]
    fn accepts_id_label() {
        let meta = MetadataSheet::from_rows(rows(&[&["id", "WJIFC"], &["Title", "Inside Front Cover"]]))
            .expect("should parse");
        assert_eq!(meta.document_id, "WJIFC");
    }

    /// Mock metadata in a different row order still parses
    #[test]
    fn row_order_does_not_matter() {
        let meta = MetadataSheet::from_rows(rows(&[&["Title", "A title"], &["Document ID", "X1"]]))
            .expect("should parse");
        assert_eq!(meta.document_id, "X1");
    }

    /// An empty Metadata tab fails
    #[test]
    fn empty_metadata_fails() {
        assert!(MetadataSheet::from_rows(rows(&[])).is_err());
        assert!(MetadataSheet::from_rows(rows(&[&["", ""]])).is_err());
    }

    /// A repeated required field fails
    #[test]
    fn duplicate_field_fails() {
        let mut sheet = efn7_metadata();
        sheet.push(vec!["Title".to_string(), "Another title".to_string()]);
        let err = MetadataSheet::from_rows(sheet).unwrap_err();
        assert!(err.to_string().contains("repeats"));
    }

    /// A missing Document ID or Title fails
    #[test]
    fn missing_required_fields_fail() {
        let no_id: Vec<_> = efn7_metadata().into_iter().filter(|r| r[0] != "Document ID").collect();
        assert!(MetadataSheet::from_rows(no_id).is_err());

        let mut blank_title = efn7_metadata();
        blank_title[3] = vec!["Title".to_string(), "".to_string()];
        assert!(MetadataSheet::from_rows(blank_title).is_err());
    }

    /// Mismatched types fail (date, page count, contributor role)
    #[test]
    fn mismatched_types_fail() {
        let mut bad_date = efn7_metadata();
        bad_date[9] = vec!["Date".to_string(), "April 26, 1930".to_string()];
        assert!(MetadataSheet::from_rows(bad_date).is_err());

        let mut bad_pages = efn7_metadata();
        bad_pages[5] = vec!["Pages".to_string(), "one".to_string()];
        assert!(MetadataSheet::from_rows(bad_pages).is_err());

        let mut bad_role = efn7_metadata();
        bad_role[11] = vec!["".to_string(), "Typist".to_string()];
        assert!(MetadataSheet::from_rows(bad_role).is_err());
    }

    /// Roles with spaces or capitals map to valid roles
    #[test]
    fn role_spacing_and_case_are_normalized() {
        let mut sheet = efn7_metadata();
        sheet[11] = vec!["".into(), "Cultural Advisor".into(), "EDITOR".into(), "".into()];
        let meta = MetadataSheet::from_rows(sheet).expect("should parse");
        assert!(meta.contributors[0].role.is_some());
        assert!(meta.contributors[2].role.is_none());
    }

    /// Unlabeled values before any label fail
    #[test]
    fn values_without_label_fail() {
        assert!(MetadataSheet::from_rows(rows(&[&["", "orphan"], &["Document ID", "X"]])).is_err());
    }

    /// Numbered page tabs are used in number order, any capitalization
    #[test]
    fn numbered_page_tabs_in_order() {
        let pages = page_tabs(&tabs(&["Page 2", "Metadata", "page 1", "Page 10"])).unwrap();
        assert_eq!(
            pages,
            vec![Some("page 1".to_string()), Some("Page 2".to_string()), Some("Page 10".to_string())]
        );
    }

    /// Single page document stored in a first tab named after the document
    #[test]
    fn first_tab_is_single_page() {
        assert_eq!(page_tabs(&tabs(&["WJ48--The Bible", "Metadata"])).unwrap(), vec![None]);
        assert_eq!(
            page_tabs(&tabs(&["EFN7--Funeral notice", "Metadata", "References", "Invalid References"])).unwrap(),
            vec![None]
        );
    }

    /// A sheet with no page tabs fails
    #[test]
    fn no_page_tabs_fails() {
        assert!(page_tabs(&tabs(&["Metadata", "References"])).is_err());
        assert!(page_tabs(&tabs(&[])).is_err());
    }

    /// Two tabs with the same page number fail
    #[test]
    fn duplicate_page_numbers_fail() {
        assert!(page_tabs(&tabs(&["Page 1", "page 1 ", "Metadata"])).is_err());
    }

    /// A document with no pages fails
    #[test]
    fn from_tabs_without_pages_fails() {
        assert!(DocumentSheet::from_tabs(efn7_metadata(), Vec::new()).is_err());
    }
}
