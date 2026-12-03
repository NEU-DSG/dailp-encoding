use std::fmt;
use std::str::FromStr;

/// Represents every kind of Google Drive object DAILP migrates. The doctype
/// decides which parser a DriveSpreadsheet or DriveDocument is delegated to
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum DailpDoctype {
    Index, // Index of annotated documents, pointing to each row's Document Sheet
    Document, // One annotated document with its syllabary and metadata tabs
    Toc, // Table of contents for one edited collection
    Contributors, // DAILP's contributor spreadsheet
    Connections, // Lexical connections between morphemes
    Dictionary, // Dictionary spreadsheet
    Vocabulary, // Early vocabulary spreadsheet
}

/// Represents the operations performed on a DailpDoctype
impl DailpDoctype {
    /// Every doctype, used for listing valid values in error messages
    pub const ALL: [DailpDoctype; 7] = [
        DailpDoctype::Index,
        DailpDoctype::Document,
        DailpDoctype::Toc,
        DailpDoctype::Contributors,
        DailpDoctype::Connections,
        DailpDoctype::Dictionary,
        DailpDoctype::Vocabulary,
    ];

    /// Value written to the Drive file's "dailp_doctype" property
    pub fn as_label(&self) -> &'static str {
        match self {
            DailpDoctype::Index => "index",
            DailpDoctype::Document => "document",
            DailpDoctype::Toc => "toc",
            DailpDoctype::Contributors => "contributors",
            DailpDoctype::Connections => "connections",
            DailpDoctype::Dictionary => "dictionary",
            DailpDoctype::Vocabulary => "vocabulary",
        }
    }
}

impl FromStr for DailpDoctype {
    type Err = anyhow::Error;

    /// Parses a Drive property or hard-coded label, ignoring case and spacing
    fn from_str(raw: &str) -> Result<Self, Self::Err> {
        let label = raw.trim().to_ascii_lowercase();
        DailpDoctype::ALL
            .into_iter()
            .find(|doctype| doctype.as_label() == label)
            .ok_or_else(|| {
                anyhow::anyhow!(
                    "'{}' is not a DAILP doctype, expected one of: {}",
                    raw,
                    DailpDoctype::ALL.map(|d| d.as_label()).join(", ")
                )
            })
    }
}

impl fmt::Display for DailpDoctype {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.as_label())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Every label parses back into the same doctype
    #[test]
    fn labels_round_trip() {
        for doctype in DailpDoctype::ALL {
            assert_eq!(doctype.as_label().parse::<DailpDoctype>().unwrap(), doctype);
        }
    }

    /// Parsing ignores case and whitespace, as labels may be typed by hand on Drive
    #[test]
    fn parsing_ignores_case_and_whitespace() {
        assert_eq!("TOC".parse::<DailpDoctype>().unwrap(), DailpDoctype::Toc);
        assert_eq!(" Index ".parse::<DailpDoctype>().unwrap(), DailpDoctype::Index);
    }

    /// Unknown labels fail
    #[test]
    fn parsing_unknown_label_fails() {
        assert!("".parse::<DailpDoctype>().is_err());
        assert!("translation".parse::<DailpDoctype>().is_err());
    }
}
