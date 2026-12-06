use crate::dailp_doctype::DailpDoctype;
use crate::drive_location::DriveLocation;

/// Represents a sheet we wish to import at the top-level. Pairs the Drive ID
/// with a human readable name so failures can be reported
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SheetInput {
    pub name: String, // Human readable name
    pub location: DriveLocation, // Where the resource lives on Google Drive
    pub doctype: DailpDoctype, // Expected doctype
}

/// Represents the operations performed on a SheetInput
impl SheetInput {
    /// Builds a SheetInput from a name and a raw ID or URL, failing if the
    /// location has no valid Drive ID
    pub fn new(
        name: impl Into<String>,
        location: &str,
        doctype: DailpDoctype,
    ) -> Result<Self, anyhow::Error> {
        let name = name.into();
        let location = DriveLocation::parse(location)
            .map_err(|e| anyhow::anyhow!("SheetInput '{}': {}", name, e))?;

        Ok(SheetInput {
            name,
            location,
            doctype,
        })
    }

    /// `stage` is TF_STAGE ("" | "dev" | "uat" | "prod"), which picks between 
    /// the prod and development copies of the index and CWKW TOC
    pub fn hard_coded(stage: &str) -> Vec<SheetInput> {
        let is_prod = stage == "prod";
        use DailpDoctype::*;

        // (name, id, doctype) which was grabbed from the original migration documents
        let entries: &[(&str, &str, DailpDoctype)] = &[
            if is_prod {
                ("DAILP Annotated Texts Index", "1sDTRFoJylUqsZlxU57k1Uj8oHhbM3MAzU8sDgTfO7Mk", Index)
            } else {
                ("DAILP Annotated Texts Index (dev)", "1cjGMIPLQkOpE1f2eB11GDIODCEj2uQB9e9w2LHh-wiI", Index)
            },
            if is_prod {
                ("CWKW Table of Contents", "12R07Ks8A5g2jffqoILJw7nRn6GehwNwdwosxaJBwNNM", Toc)
            } else {
                ("CWKW Table of Contents (dev)", "1moxVGRJsNQlfQ7MWDzxRfx4_xyo-QZOUHi8wISoTw_Y", Toc)
            },
            // TODO: Willie Jumper has no separate prod TOC yet
            ("Willie Jumper Manuscripts Table of Contents", "1fDYTFrIvU-mCBPyQfRZcwG8sGM4td9kGECxnuJe2StA", Toc),
            ("Contributor Information", "1ATTekY411Jz63k6VMDn3ISFu8_f75LYFErCGY-pxVkQ", Contributors),
            // NOTE: marked as deleted on Drive, kept so its absence is reported
            ("DAILP Connections", "1ab9ddOiuoCbCaYWwhDOLk-Xj8OOS0dkHwmMqktZabpM", Connections),
            ("DF1975--Master", "11ssqdimOQc_hp3Zk8Y55m6DFfKR96OOpclUg5wcGSVE", Dictionary),
            ("ROOT NOUNS--Master", "1XuQIKzhGf_mGCH4-bHNBAaQqTAJDNtPbNHjQDhszVRo", Dictionary),
            ("Irregular Nouns", "1urfgtarnSypCgb5lSOhQGhhDcg1ozQ1r4jtCJ8Bu-vw", Dictionary),
            ("Participle Nouns", "1JRmOx5_LlnoLQhzhyb3NmA4FAfMM2XRoT9ntyWtPEnk", Dictionary),
            ("Infinitive Nouns", "1feuNOuzm0-TpotKyjebKwuXV4MYv-jnU5zLamczqu5U", Dictionary),
            ("Body Parts Nouns", "1xdnJuTsLBwxbCz9ffJmQNeX-xNYSmntoiRTu9Uwgu5I", Dictionary),
            ("Root Adjectives", "1R5EhHRq-hlMcYKLzwY2bLAvC-LEeVklHJEHgL6dt5L4", Dictionary),
            ("DF2003", "18cKXgsfmVhRZ2ud8Cd7YDSHexs1ODHo6fkTPrmnwI1g", Dictionary),
            ("DF1975 Numerals", "1MB_FCG3QhmX-pw9t9PyMtFlV8SCvgXzWz8B9BdvEtec", Dictionary),
            ("AC1995", "1x02KTuF0yyEFcrJwkfFiBKj79ysQTZfLKB6hKeq-ZT8", Dictionary),
            ("PF1975 Grammatical Appendix", "1VjpKXMqb7CgFKE5lk9E6gqL-k6JKZ3FVUvhnqiMZYQg", Dictionary),
            ("AG1836", "1EPsHXNIqGgsPtTP-V86ItFfJ5vwxKIV2qx9sycrARsg", Vocabulary),
            ("DC1800", "1zq0qQ6jv8ym6VZNIAoiavGQeGhIWM0M1ZfOM9ngA49w", Vocabulary),
            ("TS1822", "1sZEhIBoEGp1nTsvpDcFqLm6HAjz0YBTlWW-uzkAzQkM", Vocabulary),
            ("JDB1771", "1pYYS_jv01rccXhue2vX0xnLqMnCg-PoFDE4WSOA6hVQ", Vocabulary),
            ("BH1784", "1fhV3DTHzh9ffqUFfHPSALjotgkXEvKKMNfE5G8ZYVC8", Vocabulary),
            ("WP1796", "1H2Z26jHh6bb1p7xVfv3P2vvD73eifiLR7Ss5k1HpUfM", Vocabulary),
            ("JH1823", "1Uj7bk1wvTbXopL52mm-b9s3RLw7iSA_RFAt_ccFg_bQ", Vocabulary),
            ("DB1884", "1hLPiRBdKUX7jaLVE6MFLgfrTMBJGNHFb8P-2MM81YIo", Vocabulary),
            ("BB1797", "1SRTn65vbHrjmc54hVFSmBba6Cnh8KPn5LQ8qmk_kJMc", Vocabulary),
            ("BB1819", "1OTtJuh1n5Z05JYxFVbilwvwjvhCUETUHhzhMw1zWGsw", Vocabulary),
            ("JA1775", "1Gfa_Ef1KFKp9ig1AlF65hxaXe43ffV_U_xKQGkD0mnc", Vocabulary),
            ("JM1887", "1RqtDUzYCRMx7AOSp7aICCis40m4kZQpUsd2thav_m50", Vocabulary),
        ];

        entries
            .iter()
            .map(|(name, id, doctype)| {
                // Hard-coded IDs are checked by tests, so a failure here is a typo
                SheetInput::new(*name, id, *doctype)
                    .expect("hard-coded SheetInput should have a valid Drive ID")
            })
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;

    /// A collection with SheetInputs for all currently hard-coded
    /// sheets must exist, including their doctype
    #[test]
    fn hard_coded_inputs_exist_with_doctypes() {
        for stage in ["", "dev", "uat", "prod"] {
            let inputs = SheetInput::hard_coded(stage);
            assert!(!inputs.is_empty());

            for input in &inputs {
                assert!(input.location.id().is_ok(), "{} has a bad ID", input.name);
            }

            let index_count = inputs
                .iter()
                .filter(|i| i.doctype == DailpDoctype::Index)
                .count();
            assert_eq!(index_count, 1, "exactly one index sheet per stage");
        }
    }

    /// No hard-coded sheet is listed twice
    #[test]
    fn hard_coded_inputs_are_unique() {
        let inputs = SheetInput::hard_coded("prod");
        let ids: HashSet<String> = inputs.iter().map(|i| i.location.id().unwrap()).collect();
        assert_eq!(ids.len(), inputs.len());
    }

    /// Prod and dev point at different index sheets
    #[test]
    fn stage_selects_index_sheet() {
        let index_id = |stage| {
            SheetInput::hard_coded(stage)
                .into_iter()
                .find(|i| i.doctype == DailpDoctype::Index)
                .unwrap()
                .location
                .id()
                .unwrap()
        };
        assert_eq!(index_id("prod"), "1sDTRFoJylUqsZlxU57k1Uj8oHhbM3MAzU8sDgTfO7Mk");
        assert_eq!(index_id("dev"), "1cjGMIPLQkOpE1f2eB11GDIODCEj2uQB9e9w2LHh-wiI");
    }

    /// SheetInput using a full URL, from the documentation examples
    #[test]
    fn builds_from_full_url() {
        let input = SheetInput::new(
            "DAILP Annotated Texts Index",
            "https://docs.google.com/spreadsheets/d/1sDTRFoJylUqsZlxU57k1Uj8oHhbM3MAzU8sDgTfO7Mk/edit?usp=drive_web&ouid=102588769855242192956",
            DailpDoctype::Index,
        )
        .expect("should build");
        assert_eq!(
            input.location.id().unwrap(),
            "1sDTRFoJylUqsZlxU57k1Uj8oHhbM3MAzU8sDgTfO7Mk"
        );
    }

    /// SheetInput from a bare ID keeps its required doctype
    #[test]
    fn builds_from_bare_id_with_doctype() {
        let input = SheetInput::new(
            "CWKW Table of Contents",
            "12R07Ks8A5g2jffqoILJw7nRn6GehwNwdwosxaJBwNNM",
            DailpDoctype::Toc,
        )
        .expect("should build");
        assert_eq!(input.doctype, DailpDoctype::Toc);
        assert_eq!(input.name, "CWKW Table of Contents");
    }

    /// SheetInput with an invalid location fails and names the input
    #[test]
    fn building_with_bad_location_fails() {
        let err = SheetInput::new("Broken Row", "n/a", DailpDoctype::Document).unwrap_err();
        assert!(err.to_string().contains("Broken Row"));
    }
}
