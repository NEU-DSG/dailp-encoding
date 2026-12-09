import React, { useEffect, useState } from "react"
import Markdown from "react-markdown"
import { navigate } from "vite-plugin-ssr/client/router"
import { UserRole } from "src/auth"
import * as alertCSS from "src/components/alert.css"
import { AuthGuard } from "src/components/auth-guard"
import { usePageByPathQuery, useUpsertPageMutation } from "src/graphql/dailp"
import Layout from "src/layout"
import {
  useLocation,
  usePageContext,
  useRouteParams,
} from "src/renderer/PageShell"
import { sanitizeHtml, sanitizeHtmlWithReport } from "src/sanitize-html"

const DISALLOWED_WORDS = [
  "admin",
  "api",
  "edit",
  "login",
  "logout",
  "dashboard",
  // Add more disallowed words as needed
]

const FORM_ID = "edit-page-form"

const NewPage = () => {
  const [title, setTitle] = useState("")
  const [content, setContent] = useState("")
  const [error, setError] = useState<string | null>(null)
  const location = useLocation()
  const [path, setPath] = useState(location.search["path"] ?? "/")

  const [isNew, setIsNew] = useState(true)

  const formatPath = (path: string) => {
    let regularizedPath = path
      .toLowerCase()
      .replace(/ /g, "-")
      .replace(/[^a-z0-9-/]/g, "")
    return regularizedPath.startsWith("/")
      ? regularizedPath
      : `/${regularizedPath}`
  }

  const [{ data }, reexec] = usePageByPathQuery({
    variables: { path },
    requestPolicy: "network-only",
  })
  useEffect(() => {
    if (data?.pageByPath?.body?.[0]?.__typename === "Markdown") {
      setTitle(data?.pageByPath?.title ?? "")
      setContent(data?.pageByPath?.body?.[0]?.content ?? "")
      setIsNew(false)
    } else {
      setIsNew(true)
      setTitle("")
      setContent("")
    }
  }, [data])

  const [_, upsertPage] = useUpsertPageMutation()
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setError(null)
    let error: string | null = null
    if (content.length === 0 || title.length === 0 || path.length === 0) {
      error = "Please fill in all fields"
    } else {
      error = validatePath(path)
    }

    reexec({ variables: { path } })
    if (error !== null) {
      alert("error: " + error)
      setError(error)
      return
    }
    if (!isNew) {
      const confirm = window.confirm(
        "Page already exists. Would you like to overwrite it?"
      )
      if (!confirm) {
        return
      }
    }

    const sanitizedContent = isHtml ? sanitizeHtml(content) : content
    upsertPage({
      pageInput: {
        title,
        body: [sanitizedContent],
        path: formatPath(path),
      },
    }).then((res) => {
      if (res.error) {
        setError(res.error.message)
      } else {
        setError(null)
        navigate(`${formatPath(path)}`)
      }
    })
  }

  const validatePath = (path: string): string | null => {
    const formatted = formatPath(path)
    const pathSegments = formatted.split("/").filter(Boolean) // Remove empty strings
    if (path.trim().length == 0 || path == "/new-page") {
      return `Please provide a meaningful path.`
    }
    // Check if any segment contains a disallowed word
    for (const segment of pathSegments) {
      for (const disallowed of DISALLOWED_WORDS) {
        if (segment === disallowed || segment.includes(disallowed)) {
          return `Path cannot contain the word "${disallowed}"`
        }
      }
    }

    return null
  }

  const isHtml = content.charAt(0) === "<"
  const sanitizeReport = isHtml ? sanitizeHtmlWithReport(content) : null
  const hasRemovals =
    sanitizeReport !== null &&
    (sanitizeReport.removedTags.length > 0 ||
      sanitizeReport.removedAttrs.length > 0)

  return (
    <AuthGuard requiredRoles={[UserRole.Editor]}>
      <Layout>
        <main>
          <h1>
            {isNew
              ? "New content page"
              : "Editing: " + data?.pageByPath?.title + " @ " + path}
          </h1>
          {error && <p>{error}</p>}
          <form id={FORM_ID} onSubmit={handleSubmit} />
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "5px",
              alignItems: "center",
            }}
          >
            <label htmlFor="path">Path:</label>
            <div
              style={{
                display: "flex",
                width: "80%",
                border: "1px solid #ccc",
                borderRadius: "4px",
                alignItems: "center",
              }}
            >
              <input
                id="path"
                form={FORM_ID}
                type="text"
                placeholder="page-name"
                value={path}
                onChange={(e) => {
                  setPath(e.target.value)
                }}
                style={{
                  flex: 1,
                  border: "none",
                  outline: "none",
                  padding: "8px 12px",
                }}
              />
            </div>
            <br />
            <label htmlFor="title">Title:</label>
            <input
              form={FORM_ID}
              style={{ width: "50%" }}
              type="text"
              placeholder="title"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value)
              }}
            />
            <br />
            {hasRemovals && sanitizeReport && (
              // The Alert component but using the noticeNoMargin style to keep the p tag centered.
              <div className={alertCSS.wrapper}>
                <div className={alertCSS.noticeNoMargin} role="alert">
                  <p>
                    <strong>The following were removed for safety:</strong>{" "}
                    {[
                      ...sanitizeReport.removedTags.map((t) => `<${t}>`),
                      ...sanitizeReport.removedAttrs.map((a) => `${a}=`),
                    ].join(", ")}
                  </p>
                </div>
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "row", gap: "10px" }}>
              <textarea
                form={FORM_ID}
                style={{ width: "50%" }}
                placeholder="content"
                value={content}
                onChange={(e) => {
                  setContent(e.target.value)
                }}
              />
              <div
                onSubmit={(e) => e.preventDefault()}
                style={{
                  border: "1px solid black",
                  padding: "10px",
                  width: "50%",
                }}
              >
                {isHtml ? (
                  <div
                    dangerouslySetInnerHTML={{
                      __html: sanitizeReport?.clean ?? sanitizeHtml(content),
                    }}
                  />
                ) : (
                  <Markdown>{content}</Markdown>
                )}
              </div>
            </div>
            <button type="submit" form={FORM_ID} style={{ width: "50%" }}>
              Save
            </button>
          </div>
        </main>
      </Layout>
    </AuthGuard>
  )
}

// preview content component

export const Page = NewPage
