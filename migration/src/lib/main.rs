mod dailp_doctype;
mod drive_api;
mod drive_document;
mod drive_location;
mod drive_object;
mod drive_spreadsheet;
mod sheet_input;

mod document_sheet;

// !!! NOTE: Connections are skipped until a copy of the deleted source sheet is found
// (compiled for tests only so its parser stays checked)
#[cfg(test)]
mod connections_sheet;
mod contributor_sheet;
mod index_sheet;
mod toc_sheet;
mod translation_doc;

// Needed by translation_doc::TranslationDoc::from_doc_result
// TODO: remove once translations live in migration/src/lib
#[path = "../translations.rs"]
mod translations;

// Existing annotation line parser and DRS audio client, used by document_sheet
// TODO: move into migration/src/lib once the old pipeline is retired
#[allow(dead_code, unused_imports)]
#[path = "../spreadsheets.rs"]
mod spreadsheets;
#[allow(dead_code, unused_imports)]
#[path = "../audio.rs"]
mod audio;

use std::cell::Cell;
use std::collections::HashMap;
use std::time::Duration;

use clap::Parser;
use dailp::chrono::Utc;
use dailp::{Database, Translation, Uuid};

use crate::contributor_sheet::ContributorSheet;
use crate::dailp_doctype::DailpDoctype;
use crate::document_sheet::DocumentSheet;
use crate::drive_api::DriveError;
use crate::drive_document::DriveDocument;
use crate::drive_location::DriveLocation;
use crate::drive_object::DriveObject;
use crate::drive_spreadsheet::DriveSpreadsheet;
use crate::index_sheet::{Index_Row, Index_Sheet};
use crate::sheet_input::SheetInput;
use crate::toc_sheet::Toc_Sheet;

/// Pause in ms between documents to stay under the Sheets API per-minute read limit
const DOCUMENT_DELAY: u64 = 1000;

/// These must exist in the database before documents or page images can't be linked
const IMAGE_SOURCES: [(&str, &str); 2] = [
    ("beinecke", "https://collections.library.yale.edu/iiif/2"),
    ("dailp", "https://images.library.northeastern.edu/iiif/2/images/dailp"),
];

/// OAuth token used to write doctype and last retrieved labels back to Drive
const ACCESS_TOKEN_VAR: &str = "GOOGLE_DRIVE_ACCESS_TOKEN";

/// Represents the command line arguments
#[derive(Debug, Parser)]
#[command(about = "Validates and migrates DAILP Google Drive data into the database")]
struct Args {
    /// Save to the database and write labels back to Drive
    /// !NOTE: Without this flag, the run only reads and validates Drive data
    #[arg(long)]
    commit: bool,
    /// Process every DriveObject regardless of last time they were edited
    #[arg(long)]
    force: bool,
    /// Only process the first N documents with an annotation sheet (used for testing)
    #[arg(long)]
    max_documents: Option<usize>,
    /// Fail a TOC when any chapter's MSID has no document in the database which
    /// by default those chapters are saved unlinked
    #[arg(long)]
    strict_toc: bool,
}

/// Represents the metadata of an edited collection which is not stored in its TOC sheet
struct CollectionInfo {
    title: &'static str,
    description: &'static str,
    wordpress_menu_id: i64,
    slug: &'static str,
}

/// Represents the state of one migration run
struct Pipeline {
    args: Args,
    db: Option<Database>, 
    access_token: Option<String>,
    daily_limit_hit: bool, // Once the daily limit is hit, doesn't fully save
    issue_count: Cell<usize>, // Problems printed so far
    deferred_count: usize, // Inputs not attempted because of the daily limit
}

/// Migrates DAILP data from Google Drive to the database
#[tokio::main]
async fn main() -> anyhow::Result<()> {
    dotenv::dotenv().ok();
    pretty_env_logger::init();

    let args = Args::parse();
    let stage = std::env::var("TF_STAGE").unwrap_or_default();

    let db = if args.commit {
        Some(Database::connect(Some(1))?)
    } else {
        println!("Dry run: nothing will be saved. Pass --commit to save.");
        None
    };

    let access_token = std::env::var(ACCESS_TOKEN_VAR)
        .ok()
        .filter(|token| !token.trim().is_empty());
    if args.commit && access_token.is_none() {
        println!(
            "{} is not set, doctype and last retrieved labels will not be written to Drive",
            ACCESS_TOKEN_VAR
        );
    }

    let mut pipeline = Pipeline {
        args,
        db,
        access_token,
        daily_limit_hit: false,
        issue_count: Cell::new(0),
        deferred_count: 0,
    };

    let result = pipeline.run(SheetInput::hard_coded(&stage)).await;

    // Printed even when the run fails
    match pipeline.issue_count.get() {
        0 => println!("Finished with no issues"),
        count => println!("Finished with {} issues, search the output for [ISSUE]", count),
    }

    result?;

    // Exits so workflow knows to retry tomorrow
    if pipeline.daily_limit_hit {
        return Err(anyhow::anyhow!(
            "Google API daily limit reached, {} inputs deferred",
            pipeline.deferred_count
        ));
    }

    Ok(())
}

/// Represents the operations performed during one migration run
impl Pipeline {
    /// Runs every input through the pipeline, in priority order
    async fn run(&mut self, inputs: Vec<SheetInput>) -> anyhow::Result<()> {
        // Image sources are looked up by name when documents link their page images
        if let Some(db) = &self.db {
            for (title, url) in IMAGE_SOURCES {
                db.upsert_image_source(title, url).await?;
            }
        }

        for input in inputs {
            println!("Processing {}", input.name);

            let Some(object) = self.fetch_object(&input).await else {
                // Fails when every document comes from the index sheet
                if input.doctype == DailpDoctype::Index {
                    return Err(anyhow::anyhow!(
                        "Index sheet '{}' is private or does not exist",
                        input.name
                    ));
                }
                continue;
            };

            if input.doctype != DailpDoctype::Index && !self.should_process(&input, &object) {
                continue;
            }

            let Some(spreadsheet) = self.open_spreadsheet(&input, &object).await else {
                continue;
            };

            let result = match spreadsheet.doctype {
                DailpDoctype::Index => self.migrate_index(&spreadsheet).await,
                DailpDoctype::Toc => self.migrate_toc(&spreadsheet).await,
                DailpDoctype::Contributors => self.migrate_contributors(&spreadsheet).await,
                other => {
                    println!(
                        "'{}' is a {} sheet, which the new pipeline does not migrate yet",
                        input.name, other
                    );
                    Ok(())
                }
            };

            if let Err(e) = result {
                self.issue("Failed to migrate", &input.name, &input.location.url(), &e.to_string());
            }
        }

        Ok(())
    }

    /// Goes from SheetInput to DriveObject and prints errors
    async fn fetch_object(&mut self, input: &SheetInput) -> Option<DriveObject> {
        if self.daily_limit_hit {
            self.defer(input);
            return None;
        }

        let mut object = match DriveObject::new(&input.location).await {
            Ok(object) => object,
            Err(e) => {
                self.drive_issue(input, &e, "Failed to fetch from Drive");
                return None;
            }
        };

        if let Some(change) = object.reconcile_doctype(input.doctype) {
            println!(
                "Note: doctype of '{}' changed from '{}' to '{}'",
                input.name,
                change.old.map(|d| d.to_string()).unwrap_or_else(|| "none".to_string()),
                change.new
            );
        }

        Some(object)
    }

    /// Whether the object changed since its last import
    fn should_process(&mut self, input: &SheetInput, object: &DriveObject) -> bool {
        if self.args.force || object.is_outdated() {
            return true;
        }

        println!(
            "Skipped '{}': unchanged since its last import (edited {}, imported {})",
            input.name,
            object.last_edited.to_rfc3339(),
            object
                .last_retrieved
                .map(|time| time.to_rfc3339())
                .unwrap_or_default()
        );
        false
    }

    /// Goes from DriveObject to DriveSpreadsheet and reports errors
    async fn open_spreadsheet(
        &mut self,
        input: &SheetInput,
        object: &DriveObject,
    ) -> Option<DriveSpreadsheet> {
        if self.daily_limit_hit {
            self.defer(input);
            return None;
        }

        match DriveSpreadsheet::try_from_drive_object(object).await {
            Ok(spreadsheet) => Some(spreadsheet),
            Err(e) => {
                self.drive_issue(input, &e, "Not a usable spreadsheet");
                None
            }
        }
    }

    /// Prints one problem on a single line
    fn issue(&self, kind: &str, name: &str, url: &str, reason: &str) {
        self.issue_count.set(self.issue_count.get() + 1);
        // Collapse whitespace as many come from API
        let reason = reason.split_whitespace().collect::<Vec<_>>().join(" ");
        let mut line = format!("[ISSUE] {}: {}", kind, name);
        if !url.is_empty() {
            line.push_str(&format!(" ({})", url));
        }
        if !reason.is_empty() {
            line.push_str(&format!(" - {}", reason));
        }
        eprintln!("{}", line);
    }

    /// Prints a DriveError under its kind
    fn drive_issue(&mut self, input: &SheetInput, error: &DriveError, stage: &str) {
        let (kind, reason) = match error {
            DriveError::NotFound(_) => ("Missing or deleted", String::new()),
            DriveError::Unauthorized(_) => ("Not shared publicly", String::new()),
            DriveError::DailyLimit(_) => {
                self.daily_limit_hit = true;
                ("Daily API limit reached", String::new())
            }
            other => (stage, other.to_string()),
        };
        self.issue(kind, &input.name, &input.location.url(), &reason);
    }

    /// Prints an input skipped because the daily limit was already reached
    fn defer(&mut self, input: &SheetInput) {
        self.deferred_count += 1;
        self.issue(
            "Deferred until the daily API limit resets",
            &input.name,
            &input.location.url(),
            "",
        );
    }

    /// Records a successful import
    async fn finish(&mut self, mut object: DriveObject, kind: &str) {
        println!("Imported {} '{}' ({})", kind, object.title, object.location.url());

        if !self.args.commit {
            return;
        }

        object.mark_retrieved(Utc::now());
        if let Some(token) = &self.access_token {
            if let Err(e) = object.push_properties(token).await {
                self.issue(
                    "Failed to write Drive labels",
                    &object.title,
                    &object.location.url(),
                    &e.to_string(),
                );
            }
        }
    }

    /// Build Index Sheet that for each row validates and sends with an annotation
    /// sheet through the Document Sheet chain
    async fn migrate_index(&mut self, spreadsheet: &DriveSpreadsheet) -> anyhow::Result<()> {
        let rows = spreadsheet.values(None).await?;
        let index = Index_Sheet::from_spreadsheet(rows)?;
        println!("Index has {} documents", index.rows.len());

        // Rows sharing an MSID can't be told apart and therefroe none of them are imported
        for row in &index.duplicate_rows {
            let reason = format!(
                "Ms. ID '{}' is used by more than one index row (this is row {})",
                row.msid, row.row_number
            );
            let link = row.annotation_sheet_link.clone().unwrap_or_default();
            self.issue(
                "Duplicate Ms. ID",
                &format!("{}-{}", row.msid, row.title),
                &link,
                &reason,
            );
        }

        // Database ID of each index section which is created on first save
        let mut section_ids: HashMap<String, Uuid> = HashMap::new();
        // Position of each document within its section
        let mut order_in_section: HashMap<String, i64> = HashMap::new();
        let mut attempted = 0;

        for row in &index.rows {
            // Entries without an annotation sheet are skipped and printed
            let Some(link) = &row.annotation_sheet_link else {
                println!(
                    "Skipped '{}-{}': no Annotation Sheet in the index (row {})",
                    row.msid, row.title, row.row_number
                );
                continue;
            };

            if let Some(max) = self.args.max_documents {
                if attempted >= max {
                    println!("Reached -max-documents {}, skipping the remaining documents", max);
                    break;
                }
            }
            attempted += 1;

            let order_index = {
                let counter = order_in_section.entry(row.parent_title.clone()).or_insert(0);
                let current = *counter;
                *counter += 1;
                current
            };

            self.migrate_document(row, link, order_index, &mut section_ids)
                .await;
            tokio::time::sleep(Duration::from_millis(DOCUMENT_DELAY)).await;
        }

        Ok(())
    }

    /// For each index row, create the annodated doc, skipping failed rows
    async fn migrate_document(
        &mut self,
        row: &Index_Row,
        link: &str,
        order_index: i64,
        section_ids: &mut HashMap<String, Uuid>,
    ) {
        let name = format!("{}-{}", row.msid, row.title);
        let input = match SheetInput::new(name.clone(), link, DailpDoctype::Document) {
            Ok(input) => input,
            Err(e) => {
                self.issue("Bad Annotation Sheet link", &name, link, &e.to_string());
                return;
            }
        };
        println!("Document {}", input.name);

        let Some(object) = self.fetch_object(&input).await else {
            return;
        };
        if !self.should_process(&input, &object) {
            return;
        }
        let Some(spreadsheet) = self.open_spreadsheet(&input, &object).await else {
            return;
        };

        // Builds Document Sheet
        let document = match DocumentSheet::fetch(&spreadsheet).await {
            Ok(document) => document,
            Err(e) => {
                self.issue(
                    "Not a valid Document Sheet",
                    &input.name,
                    &input.location.url(),
                    &e.to_string(),
                );
                return;
            }
        };
        if document.metadata.document_id != row.msid {
            println!(
                "Note: index MSID '{}' differs from Metadata Document ID '{}', saving as '{}'",
                row.msid, document.metadata.document_id, document.metadata.document_id
            );
        }

        // Builds dailp type translation
        let translation = self.fetch_translation(&input, &document).await;

        // Builds dialp type document sheet. This builts segements first
        // to prevent partial writes
        let built = async {
            let meta = document
                .into_metadata(translation, self.db.as_ref(), order_index)
                .await?;
            let segments = document.into_segments(&meta)?;
            anyhow::Ok((meta, segments))
        }
        .await;
        let (meta, segments) = match built {
            Ok(built) => built,
            Err(e) => {
                self.issue(
                    "Failed to become a document",
                    &input.name,
                    &input.location.url(),
                    &e.to_string(),
                );
                return;
            }
        };

        let Some(db) = &self.db else {
            println!(
                "Validated '{}': {} pages, {} annotation segments",
                meta.short_name,
                document.pages.len(),
                segments.iter().flatten().flatten().count()
            );
            return;
        };

        match Self::save_document(db, row, &document, meta, section_ids).await {
            Ok(true) => self.finish(spreadsheet.object.clone(), "document").await,
            Ok(false) => {}
            Err(e) => self.issue(
                "Failed to save",
                &input.name,
                &input.location.url(),
                &e.to_string(),
            ),
        }
    }

    /// Saves one validated document, returning false when a document with the same
    /// short name already exists
    async fn save_document(
        db: &Database,
        row: &Index_Row,
        document: &DocumentSheet,
        meta: dailp::DocumentMetadata,
        section_ids: &mut HashMap<String, Uuid>,
    ) -> anyhow::Result<bool> {
        if let Some(existing) = db.document_id_from_name(&meta.short_name).await? {
            println!(
                "'{}' already exists with ID {}, skipping (updating documents is not supported yet)",
                meta.short_name, existing.0
            );
            return Ok(false);
        }

        let collection_id = match section_ids.get(&row.parent_title) {
            Some(id) => *id,
            None => {
                let id = db
                    .insert_top_collection(row.parent_title.clone(), section_ids.len() as i64)
                    .await?;
                section_ids.insert(row.parent_title.clone(), id);
                id
            }
        };

        let order_index = meta.order_index;
        let document_id = db.insert_document(&meta, collection_id, order_index).await?;
        let meta = dailp::DocumentMetadata {
            id: document_id,
            ..meta
        };

        // Rebuilt with the real document ID which the segments reference
        let segments = document.into_segments(&meta)?;
        db.insert_document_contents(dailp::AnnotatedDoc::new(meta, segments))
            .await?;

        Ok(true)
    }

    /// Follows a Document Sheet's translation link but if not accessible, document
    /// is saved without a translation
    async fn fetch_translation(
        &mut self,
        input: &SheetInput,
        document: &DocumentSheet,
    ) -> Option<Translation> {
        let name = input.name.clone();
        let url = input.location.url();

        let Some(link) = &document.metadata.translation_link else {
            self.issue("Missing translation", &name, &url, "No translation link in Metadata");
            return None;
        };
        let location = match DriveLocation::parse(link) {
            Ok(location) => location,
            Err(_) => {
                let reason = format!("Translation cell is not a Drive link: '{}'", link);
                self.issue("Missing translation", &name, &url, &reason);
                return None;
            }
        };

        if self.daily_limit_hit {
            self.issue("Missing translation", &name, &url, "Not attempted, daily API limit reached");
            return None;
        }

        let result = async {
            let object = DriveObject::new(&location).await?;
            Ok::<_, DriveError>(DriveDocument::try_from_drive_object(&object).await?)
        }
        .await;

        let translation = match result {
            Ok(drive_document) => drive_document.into_translation(),
            Err(e) => {
                if matches!(e, DriveError::DailyLimit(_)) {
                    self.daily_limit_hit = true;
                }
                Err(anyhow::anyhow!(e))
            }
        };

        match translation {
            Ok(translation) => Some(translation),
            Err(e) => {
                let reason = format!("{} ({})", e, location.url());
                self.issue("Missing translation", &name, &url, &reason);
                None
            }
        }
    }

    /// TOC Sheet validates the chapters
    async fn migrate_toc(&mut self, spreadsheet: &DriveSpreadsheet) -> anyhow::Result<()> {
        let rows = spreadsheet.values(None).await?;
        let toc = Toc_Sheet::from_spreadsheet(rows)?;
        println!("TOC has {} chapters", toc.rows.len());

        let Some(db) = &self.db else {
            return Ok(());
        };

        let info = collection_info(&spreadsheet.id).ok_or_else(|| {
            anyhow::anyhow!("No collection title, slug, or menu ID is known for this TOC")
        })?;

        let (collection, missing_msids) = toc
            .into_edited_collection(
                db,
                info.title.to_string(),
                info.description.to_string(),
                info.wordpress_menu_id,
                info.slug.to_string(),
            )
            .await?;

        if !missing_msids.is_empty() {
            let url = spreadsheet.object.location.url();
            for missing in &missing_msids {
                self.issue("Chapter's document not in database", info.title, &url, missing);
            }
            if self.args.strict_toc {
                return Err(anyhow::anyhow!(
                    "{} chapters reference missing documents (--strict-toc)",
                    missing_msids.len()
                ));
            }
            println!(
                "Saving {} chapters of '{}' without a linked document",
                missing_msids.len(),
                info.title
            );
        }

        db.upsert_collection(&collection).await?;
        db.insert_all_chapters(collection.chapters, collection.slug)
            .await?;

        self.finish(spreadsheet.object.clone(), "collection").await;
        Ok(())
    }

    /// Contributor Sheet validates every row
    async fn migrate_contributors(&mut self, spreadsheet: &DriveSpreadsheet) -> anyhow::Result<()> {
        let rows = spreadsheet.values(None).await?;
        let contributors = ContributorSheet::from_spreadsheet(rows.clone())?;
        println!("Contributor sheet has {} contributors", contributors.rows.len());

        let Some(db) = &self.db else {
            return Ok(());
        };

        // migrate_all prints each failed row as it happens
        let failures = ContributorSheet::migrate_all(db, rows).await?;
        for failure in &failures {
            self.issue(
                "Contributor failed to save",
                &spreadsheet.object.title,
                &spreadsheet.object.location.url(),
                &failure.to_string(),
            );
        }

        // Only stamp as retrieved when every row saved so failures retry next run
        if failures.is_empty() {
            self.finish(spreadsheet.object.clone(), "contributors").await;
        }
        Ok(())
    }
}

/// Edited collection metadata, keyed by TOC sheet ID
/// !!! NOTE: We're off wordpress but still CollectionInfo requires id
fn collection_info(toc_id: &str) -> Option<CollectionInfo> {
    match toc_id {
        // CWKW prod and dev
        "12R07Ks8A5g2jffqoILJw7nRn6GehwNwdwosxaJBwNNM"
        | "1moxVGRJsNQlfQ7MWDzxRfx4_xyo-QZOUHi8wISoTw_Y" => Some(CollectionInfo {
            title: "Cherokees Writing the Keetoowah Way",
            description: "A collection of Cherokee texts and stories from the Keetoowah tradition.",
            wordpress_menu_id: 4579,
            slug: "cwkw",
        }),
        "1fDYTFrIvU-mCBPyQfRZcwG8sGM4td9kGECxnuJe2StA" => Some(CollectionInfo {
            title: "Willie Jumper Manuscripts",
            description: "A collection of manuscripts and stories from Willie Jumper.",
            wordpress_menu_id: 4579, // TODO create unique landing page
            slug: "willie_jumper_stories",
        }),
        _ => None,
    }
}
