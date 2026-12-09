import DOMPurify from "isomorphic-dompurify"

const ALLOWED_TAGS = [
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
]

const ALLOWED_ATTR = [
  "href",
  "title",
  "alt",
  "src",
  "target",
  "rel",
  "class",
  "style",
  "loading",
  "decoding",
  "width",
  "height",
  "srcset",
  "sizes",
  "controls",
  "preload",
  "type",
  "value",
  "rows",
  "cols",
  "colspan",
  "rowspan",
]

const ALLOWED_URI_REGEXP =
  /^(?:https?:|mailto:|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i

const URL_ATTRS = ["href", "src"]

const IGNORED_REMOVALS = ["body", "#comment", "#text"]

DOMPurify.addHook("uponSanitizeAttribute", (_node, data) => {
  if (URL_ATTRS.includes(data.attrName) && /^data:/i.test(data.attrValue)) {
    data.keepAttr = false
  }
})

export const sanitizeHtml = (input: string): string =>
  DOMPurify.sanitize(input, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOWED_URI_REGEXP,
  })

export interface SanitizeReport {
  clean: string
  removedTags: string[]
  removedAttrs: string[]
}

export const sanitizeHtmlWithReport = (input: string): SanitizeReport => {
  const clean = sanitizeHtml(input)

  const removedNodes = new Set<Node>()
  const removedTags = new Set<string>()
  const removedAttrs = new Set<string>()

  for (const item of DOMPurify.removed) {
    if ("element" in item) {
      removedNodes.add(item.element)
      const tag = item.element.nodeName.toLowerCase()
      if (!IGNORED_REMOVALS.includes(tag)) removedTags.add(tag)
    }
  }
  for (const item of DOMPurify.removed) {
    if ("attribute" in item && item.attribute && !removedNodes.has(item.from)) {
      removedAttrs.add(item.attribute.name)
    }
  }

  return {
    clean,
    removedTags: [...removedTags].sort(),
    removedAttrs: [...removedAttrs].sort(),
  }
}
