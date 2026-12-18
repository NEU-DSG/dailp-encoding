import "@reach/dialog/styles.css"
import React, { Fragment, useEffect, useState } from "react"
import { Helmet } from "react-helmet"
import { unstable_Form as Form } from "reakit"
import { UserRole, useCredentials, useUserRole } from "src/auth"
import { IconButton, Link } from "src/components"
import { useForm } from "src/edit-doc-data-form-context"
import EditDocPanel, { EditButton } from "src/edit-doc-data-panel"
import * as Dailp from "src/graphql/dailp"
import { fullWidth } from "src/style/utils.css"
import Cite from "../../utils/citation-config"
import CitationField from "./citation-field"
import * as styles from "./document-info.css"
import * as css from "./document.css"
import {
  EditDocumentModal,
  EditDocumentModalProps,
} from "./edit-document-modal"
import { EditingProvider, useEditing } from "./editing-context"

export type TabSegment = Dailp.DocumentMetadataUpdate | Document
export type Document = NonNullable<Dailp.AnnotatedDocumentQuery["document"]>

const alwaysIncludedFields = new Set([
  "Title",
  "Date Created",
  "Creator",
  "Contributors",
  "Citation",
])

export const DocumentInfo = ({
  doc,
  selectedFields,
}: {
  doc: Document
  selectedFields?: Set<string>
}) => {
  const showField = (key: string) =>
    !selectedFields || alwaysIncludedFields.has(key) || selectedFields.has(key)
  const empty = (label: string) => (
    <>
      <span className={styles.screenOnly}>{label}</span>
      <span className={styles.printOnly}>--</span>
    </>
  )
  const [{ data }, reexecuteQuery] = Dailp.useDocumentDetailsQuery({
    variables: { slug: doc.slug! },
  })
  const token = useCredentials()
  const { form } = useForm()
  const { isEditing, setIsEditing } = useEditing()
  const [, updateDocument] = Dailp.useUpdateDocumentMetadataMutation()

  // Define which roles have metadata editing permissions
  const userRole = useUserRole()
  const canEdit = userRole === UserRole.Editor || userRole === UserRole.Admin

  const [citation, setCitation] = React.useState<string>("")

  // Initialize citation format from localStorage
  const [citeFormat, setCiteFormat] = React.useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("preferredCitationFormat") || "apa"
    }
    return "apa"
  })

  // Success/failure message for editing metadata
  const [message, setMessage] = React.useState<null | {
    type: "success" | "error"
    message: string
  }>(null)

  const docData: Dailp.AnnotatedDoc = data?.document as Dailp.AnnotatedDoc

  // Query IIIF link for format type of this document
  const [{ data: iiifData }] = Dailp.useIiifSourceForDocumentMetadataQuery({
    variables: { documentId: doc.id },
    pause: !doc.id,
  })

  const [iiifFormat, setIiifFormat] = useState<string>(
    "Format Not Yet Available."
  )

  // When URL is accessible, grab format type from IIIF url info.json
  useEffect(() => {
    if (!iiifData?.iiifSourceForDocumentMetadata) return

    fetch(iiifData.iiifSourceForDocumentMetadata)
      .then((res) => {
        if (!res.ok)
          throw new Error(`Request failed: ${res.status} ${res.statusText}`)
        return res.json()
      })
      .then((info) => {
        const formats = info?.profile?.[1]?.formats
        if (Array.isArray(formats) && formats.length > 0) {
          setIiifFormat(formats[0])
        }
      })
      .catch((err) => console.error(err))
  }, [iiifData])

  // if (!docData) {
  //   return null
  // }

  // Generate citation (is there a better way to do this?)
  React.useEffect(() => {
    if (!docData) return

    try {
      const metadata = {
        title: docData.title,
        author: docData.creators?.map((c) => ({ literal: c.name })) || [],
        issued: docData.date
          ? {
              "date-parts": [
                [
                  docData.date.year,
                  docData.date.month || 1,
                  docData.date.day || 1,
                ],
              ],
            }
          : undefined,
        type: docData.format?.name?.toLowerCase() || "document",
      }

      const docCitation = new Cite(metadata).format("bibliography", {
        format: "text",
        template: citeFormat,
        lang: "en-US",
      })

      setCitation(docCitation)
    } catch (err) {
      console.error("Citation error:", err)
      setCitation("Error generating citation")
    }
  }, [docData, citeFormat]) // Regenerate when docData or citeFormat changes

  // Debug: check if data has been fetched
  if (!docData) {
    return <div>Loading document information...</div>
  }

  const handleUpdate = async (changes: any) => {
    try {
      // Update citation format if it changed and save to localStorage
      if (changes.citeFormat) {
        setCiteFormat(changes.citeFormat)
        if (typeof window !== "undefined") {
          localStorage.setItem("preferredCitationFormat", changes.citeFormat)
        }
      }

      // Format date
      let writtenAtValue = null
      if (changes.date) {
        if (typeof changes.date === "string") {
          const year = parseInt(changes.date)
          if (!isNaN(year)) {
            writtenAtValue = { year, month: 1, day: 1 }
          }
        } else if (typeof changes.date === "object" && "year" in changes.date) {
          writtenAtValue = {
            year: changes.date.year,
            month: changes.date.month || 1,
            day: changes.date.day || 1,
          }
        }
      }

      await updateDocument({
        document: {
          id: doc.id,
          title: changes.title,
          format: changes.format,
          genre: changes.genre,
          contributors: changes.contributors.map((c: any) => ({
            name: c.name,
            role: c.role,
          })),
          creators: changes.creator,
          keywords: changes.keywords,
          languages: changes.languages,
          spatialCoverage: changes.spatialCoverage,
          subjectHeadings: changes.subjectHeadings,
          writtenAt: writtenAtValue,
          associatedPeople: changes.associatedPeople,
        },
      })

      await reexecuteQuery({ requestPolicy: "network-only" })
      setIsEditing(false)

      setMessage({
        type: "success",
        message: "Document metadata updated successfully.",
      })
    } catch (error) {
      console.error("Failed to update document:", error)
      setIsEditing(false)

      setMessage({
        type: "error",
        message: "Failed to update document metadata.",
      })
    }
  }

  // Format date for display
  const formatDate = (dateObj: any) => {
    if (!dateObj) return "N/A"
    const { year, month, day } = dateObj
    if (month && day) {
      return new Date(year, month - 1, day).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    }
    return year.toString()
  }

  // Format contributors for display
  const formatContributors = () => {
    if (!docData.contributors || docData.contributors.length === 0) return null
    return docData.contributors.map((c) => `${c.name} (${c.role})`).join(", ")
  }

  // Format arrays for display
  const formatArray = (arr: readonly any[] | undefined | null) => {
    if (!arr || arr.length === 0) return null

    // Map over array and extract name if it's an object, otherwise use the value directly
    return arr
      .map((item) => {
        if (item && typeof item === "object" && item.name) {
          return item.name
        }
        return item
      })
      .join(", ")
  }

  const contributorsList = (
    <>
      <Helmet>
        <title>{docData.title} - Details</title>
      </Helmet>
      <section className={fullWidth}>
        <h3 className={css.topMargin}>Contributors</h3>
        <ul>
          {docData.contributors.map((person) => (
            <li key={person.name}>
              {person.name}: {person.role}
            </li>
          ))}
        </ul>
      </section>
    </>
  )

  const metadataDisplay = (
    <div className={styles.container}>
      <Helmet>
        <title>{docData.title} - Details</title>
      </Helmet>

      <div className={styles.header}>
        <h2 className={styles.title}>Document Information</h2>
        <p className={styles.subtitle}>
          {/* {docData.uploadedAt && `Uploaded ${new Date(docData.uploadedAt).toLocaleDateString()}`}
          {docData.editedAt && ` • Last Edited ${new Date(docData.editedAt).toLocaleDateString()}`} */}
          {canEdit && token && !isEditing && <EditButton />}
        </p>
      </div>

      <div className={styles.infoSection}>
        {showField("Title") && (
          <div className={styles.field}>
            <div className={styles.label}>TITLE</div>
            <div className={styles.value}>
              {docData.title || "Title Not Yet Available."}
            </div>
          </div>
        )}

        {showField("Date Created") && (
          <div className={styles.field}>
            <div className={styles.label}>DATE CREATED</div>
            <div className={styles.value}>
              {formatDate(docData.date) || "Date Not Available."}
            </div>
          </div>
        )}

        {showField("Genre") && (
          <div className={styles.field}>
            <div className={styles.label}>DOCUMENT TYPE</div>
            <div className={styles.value}>
              {docData.genre?.name || "Document Type Not Yet Available."}
            </div>
          </div>
        )}

        {showField("Format") && (
          <div className={styles.field}>
            <div className={styles.label}>FORMAT</div>
            <div className={styles.value}>
              {docData.format?.name || iiifFormat}
            </div>
          </div>
        )}

        {/* {docData.pages && (
          <div className={styles.field}>
            <div className={styles.label}>PAGES</div>
            <div className={styles.value}>{docData.pages}</div>
          </div>
        )} */}

        {showField("Creator") && (
          <div className={styles.field}>
            <div className={styles.label}>CREATOR</div>
            <div className={styles.value}>
              {formatArray(docData.creators) || "Creator(s) Not Available."}
            </div>
          </div>
        )}

        {showField("Contributors") && (
          <div className={styles.field}>
            <div className={styles.label}>CONTRIBUTORS</div>
            <div className={styles.value}>
              {formatContributors() || "Contributors Not Yet Available."}
            </div>
          </div>
        )}

        {showField("Source") &&
          docData.sources &&
          docData.sources.length > 0 && (
            <div className={styles.field}>
              <div className={styles.label}>SOURCE</div>
              <div className={styles.value}>
                <a href={docData.sources[0]!.link} className={styles.link}>
                  {docData.sources[0]!.link}
                </a>
              </div>
            </div>
          )}

        {/* {docData.doi && (
          <div className={styles.field}>
            <div className={styles.label}>DOI</div>
            <div className={styles.value}>
              <a href={`https://doi.org/${docData.doi}`} className={styles.link}>
                https://doi.org/{docData.doi}
              </a>
            </div>
          </div>
        )} */}

        {showField("Keywords") && (
          <div className={styles.field}>
            <div className={styles.label}>KEYWORDS</div>
            <div className={styles.value}>
              {formatArray(docData.keywords) || "Keywords Not Yet Available."}
            </div>
          </div>
        )}

        {showField("Subject Headings") && (
          <div className={styles.field}>
            <div className={styles.label}>SUBJECT HEADINGS</div>
            <div className={styles.value}>
              {formatArray(docData.subjectHeadings) ||
                "Subject Headings Not Yet Available."}
            </div>
          </div>
        )}

        {showField("Languages") && (
          <div className={styles.field}>
            <div className={styles.label}>LANGUAGES</div>
            <div className={styles.value}>
              {formatArray(docData.languages) || "Languages Not Yet Available."}
            </div>
          </div>
        )}

        {showField("Spatial Coverage") && (
          <div className={styles.field}>
            <div className={styles.label}>SPATIAL COVERAGE</div>
            <div className={styles.value}>
              {formatArray(docData.spatialCoverage) ||
                "Spatial Coverage Not Yet Available."}
            </div>
          </div>
        )}

        <div className={styles.field}>
          <div className={styles.label}>ASSOCIATED PEOPLE</div>
          <div className={styles.value}>
            {formatArray(docData.associatedPeople) ||
              "Associated People Not Yet Available."}
          </div>
        </div>
        {showField("Citation") && <CitationField citation={citation} />}
      </div>
    </div>
  )

  const panel = (
    <>
      {/* If the user is logged in, then display an edit button on the word
  panel along with its corresponding formatted header. Otherwise, display
  the normal word panel. */}
      {!isEditing && metadataDisplay}

      {isEditing ? (
        <EditDocumentModal
          key={`modal-${docData.id}-${Date.now()}`} // to remount with fresh data?
          isOpen={true}
          onClose={() => setIsEditing(false)}
          onSubmit={handleUpdate}
          documentMetadata={docData} // configure edit-document-metadata documentMetadata to expect AnnotatedDoc
          initialCiteFormat={citeFormat}
        />
      ) : (
        <></>
      )}
    </>
  )

  return (
    <Fragment>
      {panel}

      {message && (
        <div className={styles.globalMessageOverlay}>
          <div
            className={`${styles.globalMessageBox} ${
              message.type === "success" ? styles.success : styles.error
            }`}
          >
            <span>{message.message}</span>

            <IconButton
              className={styles.messageCloseButton}
              onClick={() => setMessage(null)}
              aria-label="Close message"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </IconButton>
          </div>
        </div>
      )}

      {docData.sources && docData.sources.length > 0 ? (
        <section className={fullWidth}>
          Original document provided courtesy of{" "}
          <Link href={docData.sources[0]!.link}>
            {docData.sources[0]!.name}
          </Link>
          .
        </section>
      ) : null}
    </Fragment>
  )
}

const EditDocPanel2: React.FC = () => {
  return <div>Component Content</div>
}
