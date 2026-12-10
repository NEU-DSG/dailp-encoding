//! Provides types for structuring text-based pages.
use ammonia::{Builder, UrlRelative};
use async_graphql::{InputObject, SimpleObject, Union};
use maplit::hashset;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// A website page which lives at a specific URL and has a list of blocks that
/// define its content.
#[derive(Clone, Serialize, Deserialize, SimpleObject, Debug)]
pub struct Page {
    /// The path that this page lives at, which also uniquely identifies it.
    /// For example, "/our-team"
    pub id: uuid::Uuid,
    pub title: String,
    pub body: Vec<ContentBlock>,
    pub path: String,
}

impl Page {
    pub fn build(id: uuid::Uuid, path: String, title: String, body: Vec<ContentBlock>) -> Self {
        Self {
            id,
            path,
            title,
            body,
        }
    }
}

/// Input struct for a page.
#[derive(Clone, Serialize, Deserialize, SimpleObject, InputObject)]
pub struct NewPageInput {
    /// title of new page
    pub title: String,
    /// content for page, needs to be sanitized
    pub body: Vec<String>,
    /// path of new page
    pub path: String,
}

/// A block of content, which may be one of several types.
/// Each page contains several blocks.
///
/// This type is intended to enable a custom page builder on the front-end for
/// content editors.
#[derive(Clone, Serialize, Deserialize, Union, Debug)]
#[serde(tag = "__typename")]
pub enum ContentBlock {
    /// Block of markdown prose content
    Markdown(Markdown),
    /// Gallery of images
    Gallery(Gallery),
}

/// A block of prose content, formatted with [Markdown](https://commonmark.org/).
#[derive(Clone, Serialize, Deserialize, SimpleObject, Debug)]
pub struct Markdown {
    pub content: String,
}

/// A gallery of images, which may be rendered as a slideshow or lightbox.
#[derive(Clone, Serialize, Deserialize, SimpleObject, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Gallery {
    media_urls: Vec<String>,
}

/// Prepares a page body for storage. HTML bodies are sanitized, while markdown
/// bodies are kept verbatim because they are escaped when rendered.
pub(crate) fn sanitize_page_body(body: &str) -> String {
    if body.starts_with('<') {
        sanitize_page_html(body)
    } else {
        body.to_string()
    }
}

// Sanitization MUST stay in sync with website/src/sanitize-html.ts
fn sanitize_page_html(html: &str) -> String {
    let allowed_tags = hashset![
        "p",
        "br",
        "hr",
        "span",
        "div",
        "strong",
        "em",
        "i",
        "b",
        "u",
        "a",
        "ul",
        "ol",
        "li",
        "h1",
        "h2",
        "h3",
        "h4",
        "h5",
        "h6",
        "blockquote",
        "img",
        "figure",
        "figcaption",
        "table",
        "thead",
        "tbody",
        "tr",
        "th",
        "td",
        "audio",
        "video",
        "source",
        "sup",
        "sub",
        "pre",
        "code",
        "form",
        "input",
        "textarea",
        "button",
    ];
    let allowed_attrs = hashset![
        "href", "title", "alt", "src", "target", "class", "style", "loading", "decoding", "width",
        "height", "srcset", "sizes", "controls", "preload", "type", "value", "rows", "cols",
        "colspan", "rowspan",
    ];

    Builder::new()
        .tags(allowed_tags)
        .generic_attributes(allowed_attrs)
        .generic_attribute_prefixes(hashset!["aria-", "data-"])
        .tag_attributes(HashMap::new())
        .url_schemes(hashset!["http", "https", "mailto"])
        .url_relative(UrlRelative::PassThrough)
        .clean(html)
        .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn markdown_is_stored_verbatim() {
        let markdown = "# Title\n\n> quote & more\n\n<https://example.com>\n\n`a < b && c > d`";
        assert_eq!(sanitize_page_body(markdown), markdown);
    }

    #[test]
    fn html_is_sanitized() {
        assert_eq!(
            sanitize_page_body("<p onclick=\"x()\" id=\"q\">hi</p><script>alert(1)</script>"),
            "<p>hi</p>"
        );
    }

    #[test]
    fn unsafe_urls_are_removed() {
        assert_eq!(
            sanitize_page_body("<img src=\"data:image/png;base64,iVBORw0KGgo=\">"),
            "<img>"
        );
        assert_eq!(
            sanitize_page_body("<a href=\"javascript:alert(1)\">x</a>"),
            "<a rel=\"noopener noreferrer\">x</a>"
        );
        assert_eq!(
            sanitize_page_body("<audio src=\"javascript:alert(1)\"></audio>"),
            "<audio></audio>"
        );
    }

    #[test]
    fn forms_cannot_submit_data() {
        assert_eq!(
            sanitize_page_body(
                "<form action=\"https://x.org\"><input type=\"text\" name=\"n\" value=\"v\">\
                 <button formaction=\"https://x.org\">Go</button></form>"
            ),
            "<form><input type=\"text\" value=\"v\"><button>Go</button></form>"
        );
    }

    #[test]
    fn existing_page_content_is_kept() {
        for html in [
            "<p aria-hidden=\"true\" data-index=\"0\" style=\"color: red\">x<sup>2</sup><sub>3</sub></p>",
            "<pre><code>x</code></pre>",
            "<img src=\"images/a.png\" width=\"100\" height=\"50\" loading=\"lazy\">",
            "<audio controls=\"\" src=\"https://x.org/a.mp3\"></audio>",
            "<video controls=\"\" preload=\"none\"><source src=\"https://x.org/a.mp4\" type=\"video/mp4\"></video>",
            "<textarea rows=\"5\" cols=\"100\"></textarea>",
            "<table><tbody><tr><td colspan=\"2\" rowspan=\"2\">x</td></tr></tbody></table>",
        ] {
            assert_eq!(sanitize_page_body(html), html);
        }
    }
}
