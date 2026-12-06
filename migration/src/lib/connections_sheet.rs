use std::collections::HashSet;

use dailp::{Database, LexicalConnection, MorphemeId};

/// Represents one validated row of the Connections Sheet. Each row is a chain
/// of related morphemes
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ConnectionRow {
    // A blank cell breaks the chain so two morphemes on either 
    // side of a gap are not connected by accident
    pub chains: Vec<Vec<MorphemeId>>,
    // row number from spreadsheet for error messages
    pub row_number: usize,
}

/// Represents a parsed, validated Connections Sheet
#[derive(Debug, Clone)]
pub struct ConnectionsSheet {
    pub rows: Vec<ConnectionRow>,
}

/// Represents the operations performed on the ConnectionsSheet from spreadsheets
impl ConnectionsSheet {
    /// Parses the raw sheet rows into a validated `ConnectionsSheet`
    pub fn from_spreadsheet(rows: Vec<Vec<String>>) -> Result<Self, anyhow::Error> {
        if rows.is_empty() {
            return Err(anyhow::anyhow!("Connections sheet has no rows"));
        }

        let mut connection_rows = Vec::new();

        for (offset, raw_row) in rows.into_iter().skip(1).enumerate() {
            // Skipped row 1, and rows are 1-indexed in the spreadsheet
            let row_number = offset + 2;

            // Rows with fewer than two values have nothing to connect, this
            // also skips section headers in the first column
            let filled = raw_row.iter().filter(|cell| !cell.trim().is_empty()).count();
            if filled < 2 {
                continue;
            }

            connection_rows.push(ConnectionRow::from_row(raw_row, row_number)?);
        }

        if connection_rows.is_empty() {
            return Err(anyhow::anyhow!("Connections sheet has no connection rows"));
        }

        let sheet = ConnectionsSheet {
            rows: connection_rows,
        };
        sheet.validate_no_duplicate_connections()?;

        Ok(sheet)
    }

    /// Ensures no connection is listed twice, which would mean two rows
    /// disagree about the same pair or one was copied by mistake
    fn validate_no_duplicate_connections(&self) -> Result<(), anyhow::Error> {
        let mut seen_ids = HashSet::new();
        for row in &self.rows {
            for connection in row.lexical_connections() {
                if !seen_ids.insert(connection.id.clone()) {
                    return Err(anyhow::anyhow!(
                        "Row {} duplicates connection '{}'",
                        row.row_number,
                        connection.id
                    ));
                }
            }
        }
        Ok(())
    }

    /// Maps every row into real dailp::LexicalConnection values
    pub fn into_lexical_connections(self) -> Vec<LexicalConnection> {
        self.rows
            .iter()
            .flat_map(ConnectionRow::lexical_connections)
            .collect()
    }

    /// Performs the migration, returning how many connections were saved
    pub async fn migrate_all(
        db: &Database,
        rows: Vec<Vec<String>>,
    ) -> Result<usize, anyhow::Error> {
        let connections = ConnectionsSheet::from_spreadsheet(rows)
            .map_err(|e| anyhow::anyhow!("Failed to parse Connections sheet: {}", e))?
            .into_lexical_connections();
        let count = connections.len();

        db.insert_morpheme_relations(connections).await?;

        Ok(count)
    }
}

/// Represents the operations of parsing one row into the shape of a connection row
impl ConnectionRow {
    /// Builds a ConnectionRow from the raw sheet data Vec<String>
    fn from_row(raw_row: Vec<String>, row_number: usize) -> Result<Self, anyhow::Error> {
        let mut chains: Vec<Vec<MorphemeId>> = vec![Vec::new()];

        for (col_index, cell) in raw_row.iter().enumerate() {
            let cell = cell.trim();

            // Blank cell, start a new chain
            if cell.is_empty() {
                if !chains.last().unwrap().is_empty() {
                    chains.push(Vec::new());
                }
                continue;
            }

            let morpheme = Self::parse_morpheme(cell).ok_or_else(|| {
                anyhow::anyhow!(
                    "Row {} column {} has '{}', expected DOCUMENT:gloss or DOCUMENT.index:gloss",
                    row_number,
                    col_index + 1,
                    cell
                )
            })?;
            chains.last_mut().unwrap().push(morpheme);
        }

        // A chain of one morpheme has no partner to connect to
        chains.retain(|chain| chain.len() >= 2);

        if chains.is_empty() {
            return Err(anyhow::anyhow!(
                "Row {} has values but no two adjacent morphemes to connect",
                row_number
            ));
        }

        Ok(ConnectionRow { chains, row_number })
    }

    /// Parses one cell, requiring a document name and gloss since the
    /// database drops connections without a document name
    fn parse_morpheme(cell: &str) -> Option<MorphemeId> {
        let morpheme = MorphemeId::parse(cell)?;
        let has_document = morpheme
            .document_name
            .as_deref()
            .map_or(false, |name| !name.trim().is_empty());

        if has_document && !morpheme.gloss.trim().is_empty() {
            Some(morpheme)
        } else {
            None
        }
    }

    /// Connects each morpheme to the next one in its chain
    pub fn lexical_connections(&self) -> Vec<LexicalConnection> {
        self.chains
            .iter()
            .flat_map(|chain| {
                chain
                    .windows(2)
                    .map(|pair| LexicalConnection::new(pair[0].clone(), pair[1].clone()))
            })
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

    const HEADER: &[&str] = &["Morpheme", "Related", "Related"];

    /// Mock sheet parsed with no issues
    #[test]
    fn parses_valid_sheet() {
        let sheet = rows(&[
            HEADER,
            &["DF1975:to.see", "AG1836:see", "TS1822.3:to.look"],
            &["DF1975:water", "WP1796:water"],
        ]);

        let sheet = ConnectionsSheet::from_spreadsheet(sheet).expect("should parse");
        assert_eq!(sheet.rows.len(), 2);
        assert_eq!(sheet.rows[0].chains[0].len(), 3);
        assert_eq!(sheet.rows[0].chains[0][2].index, Some(3));

        let connections = sheet.into_lexical_connections();
        assert_eq!(connections.len(), 3);
        assert_eq!(connections[0].id, "DF1975:to.see-AG1836:see");
        assert_eq!(connections[1].id, "AG1836:see-TS1822.3:to.look");
    }

    /// Section headers and single-value rows are skipped, like the old migration
    #[test]
    fn section_headers_are_skipped() {
        let sheet = rows(&[
            HEADER,
            &["Verbs"],
            &["DF1975:to.see", "AG1836:see"],
            &["", "", ""],
        ]);
        let sheet = ConnectionsSheet::from_spreadsheet(sheet).expect("should parse");
        assert_eq!(sheet.rows.len(), 1);
        assert_eq!(sheet.rows[0].row_number, 3);
    }

    /// A blank cell in the middle of a row breaks the chain
    #[test]
    fn blank_cell_breaks_chain() {
        let sheet = rows(&[
            HEADER,
            &["DF1975:a", "AG1836:a", "", "DF1975:b", "AG1836:b"],
        ]);
        let connections = ConnectionsSheet::from_spreadsheet(sheet)
            .expect("should parse")
            .into_lexical_connections();
        assert_eq!(connections.len(), 2);
        assert!(connections.iter().all(|c| c.id != "AG1836:a-DF1975:b"));
    }

    /// Mock sheet empty
    #[test]
    fn parsing_an_empty_sheet_fails() {
        assert!(ConnectionsSheet::from_spreadsheet(rows(&[])).is_err());
    }

    /// Mock sheet with only a header
    #[test]
    fn parsing_with_no_connection_rows_fails() {
        assert!(ConnectionsSheet::from_spreadsheet(rows(&[HEADER])).is_err());
    }

    /// A cell without a document name would be dropped by the database, so it fails
    #[test]
    fn parsing_with_missing_document_name_fails() {
        let sheet = rows(&[HEADER, &["DF1975:to.see", "see"]]);
        let err = ConnectionsSheet::from_spreadsheet(sheet).unwrap_err();
        assert!(err.to_string().contains("Row 2 column 2"));
    }

    /// A cell with an empty gloss fails
    #[test]
    fn parsing_with_missing_gloss_fails() {
        let sheet = rows(&[HEADER, &["DF1975:to.see", "AG1836:"]]);
        assert!(ConnectionsSheet::from_spreadsheet(sheet).is_err());
    }

    /// Values split by a gap with no partner on either side fail
    #[test]
    fn parsing_with_no_adjacent_pair_fails() {
        let sheet = rows(&[HEADER, &["DF1975:a", "", "AG1836:b"]]);
        assert!(ConnectionsSheet::from_spreadsheet(sheet).is_err());
    }

    /// Mock sheet with duplicate connections
    #[test]
    fn parsing_with_duplicate_connections_fails() {
        let sheet = rows(&[
            HEADER,
            &["DF1975:to.see", "AG1836:see"],
            &["DF1975:to.see", "AG1836:see"],
        ]);
        assert!(ConnectionsSheet::from_spreadsheet(sheet).is_err());
    }
}
