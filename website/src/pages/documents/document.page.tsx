import "@fontsource/charis-sil/400.css"
import { DialogContent, DialogOverlay } from "@reach/dialog"
import "@reach/dialog/styles.css"
import React, { useEffect, useState } from "react"
import { isMobile } from "react-device-detect"
import { Helmet } from "react-helmet"
import {
  MdOutlineBookmarkAdd,
  MdOutlineBookmarkRemove,
  MdSettings,
} from "react-icons/md/index"
import { RiArrowUpCircleFill } from "react-icons/ri/index"
import {
  Dialog,
  DialogBackdrop,
  Tab,
  TabList,
  TabPanel,
  useDialogState,
} from "reakit"
import { navigate } from "vite-plugin-ssr/client/router"
import { UserRole, useUser, useUserRole } from "src/auth"
import { useUserId } from "src/auth"
import { CommentStateProvider } from "src/comment-state-context"
import { AudioPlayer, Breadcrumbs, Button, Link } from "src/components"
import { IconTextButton } from "src/components/button"
import { CollectionAuthGuard } from "src/components/collection-auth-guard"
import { CommentValueProvider } from "src/components/edit-comment-feature"
import { DocumentAudioWithCurate } from "src/components/edit-word-audio/editor"
import { RecordDocumentAudioPanel } from "src/components/record-document-audio-panel"
import { useMediaQuery } from "src/custom-hooks"
import { FormProvider as FormProviderDoc } from "src/edit-doc-data-form-context"
import {
  FormProvider as FormProviderParagraph,
  useForm as useParagraphForm,
} from "src/edit-paragraph-form-context"
import { EditWordCheckProvider } from "src/edit-word-check-context"
import { FormProvider, useForm } from "src/edit-word-form-context"
import * as Dailp from "src/graphql/dailp"
import Layout from "src/layout"
import { drawerBg } from "src/menu.css"
import { MorphemeDetails } from "src/morpheme"
import { DocumentInfo } from "src/pages/documents/document-info"
import { PanelDetails, PanelLayout, PanelSegment } from "src/panel-layout"
import { usePreferences } from "src/preferences-context"
import { useLocation } from "src/renderer/PageShell"
import { chapterRoute, collectionWordPath } from "src/routes"
import { useScrollableTabState } from "src/scrollable-tabs"
import { AnnotatedForm, DocumentPage } from "src/segment"
import { mediaQueries } from "src/style/constants"
import { BasicMorphemeSegment, LevelOfDetail } from "src/types"
import * as styles from "../../components/homepage-header.css"
import PageImages from "../../page-image"
import * as pageImageCss from "../../page-image.css"
import * as css from "./document.css"
import { EditingProvider } from "./editing-context"
import {
  PrintDialog,
  PrintGlossary,
  PrintLayout,
  PrintLegend,
  PrintSelection,
  createDefaultPrintSelection,
  printDocument,
} from "./print-document"

enum Tabs {
  ANNOTATION = "annotation-tab",
  IMAGES = "source-image-tab",
  INFO = "info-tab",
}

export type DocumentContents = NonNullable<
  Dailp.DocumentContentsQuery["document"]
>

/** A full annotated document, including all metadata and the translation(s) */
const AnnotatedDocumentPage = (props: { id: string }) => {
  const [{ data }] = Dailp.useAnnotatedDocumentQuery({
    variables: { slug: props.id },
  })

  const wordIndex = useLocation().hash
  const index = wordIndex?.replace("w", "")
  const doc = data?.document
  if (!doc) {
    return null
  }

  useEffect(() => {
    redirectUrl(index)
  }, [props.id])

  // Redirects this document to the corresponding collection chapter containing document.
  function redirectUrl(index: string | undefined) {
    if (doc?.chapters?.length === 1) {
      const chapter = doc.chapters[0]
      const collectionSlug = chapter?.path[0]
      const chapterSlug = chapter?.path[chapter.path.length - 1]
      wordIndex
        ? navigate(
            collectionWordPath(collectionSlug!, chapterSlug!, parseInt(index!))
          )
        : navigate(chapterRoute(collectionSlug!, chapterSlug!))
    }
  }

  return (
    <CollectionAuthGuard isHidden={false}>
      <Layout>
        <Helmet title={doc?.title} />
        <main className={css.annotatedDocument}>
          <DocumentTitleHeader doc={doc} />
          <TabSet doc={doc} />
        </main>
      </Layout>
    </CollectionAuthGuard>
  )
}
export const Page = AnnotatedDocumentPage

export const TabSet = ({
  doc,
  breadcrumbString,
}: {
  doc: Dailp.DocumentFieldsFragment
  breadcrumbString?: string
}) => {
  const [printDialogOpen, setPrintDialogOpen] = useState(false)
  const [pendingPrint, setPendingPrint] = useState<string | null>(null)
  const [printOptions, setPrintOptions] = useState<PrintSelection>(
    createDefaultPrintSelection
  )

  useEffect(() => {
    if (pendingPrint === null) return
    document.fonts.ready.then(() => {
      window.print()
      setPendingPrint(null)
    })
  }, [pendingPrint])

  const [isScrollVisible, setIsScrollVisible] = useState(1)
  const handleScroll = () => {
    if (document.documentElement.scrollHeight > 3000) {
      setIsScrollVisible(window.scrollY > 2000 ? 2 : 1)
    } else {
      setIsScrollVisible(0)
    }
  }
  // Add the scroll event listener when the component is mounted.
  // window (and document) cannot seem to be accessed on its own so we need to use this method instead.
  useEffect(() => {
    window.addEventListener("scroll", handleScroll)
    // Remove the scroll event listener on component unmount
    return () => {
      window.removeEventListener("scroll", handleScroll)
    }
  }, [])

  const tabs = useScrollableTabState({ selectedId: Tabs.ANNOTATION })
  const { levelOfDetail } = usePreferences()
  // const [{ data }] = Dailp.useDocumentDetailsQuery({
  //   variables: { slug: doc.slug! },
  // })
  // const docData = data?.document
  // if (!docData) {
  //   return null
  // }
  const pageImagesContent = doc.translatedPages ? (
    <PageImages
      pageImages={{
        urls:
          doc.translatedPages
            ?.filter((p) => !!p.image)
            .map((p) => p.image!.url) ?? [],
      }}
      document={doc}
    />
  ) : null

  let scrollTopClass = null
  switch (isScrollVisible) {
    case 0:
      scrollTopClass = css.noScrollTop
      break
    case 1:
      scrollTopClass = css.hideScrollTop
      break
    case 2:
      scrollTopClass = css.showScrollTop
      break
    default:
      scrollTopClass = css.noScrollTop
  }
  return (
    <>
      {!isMobile && (
        <div className={css.alignRight}>
          <Button
            onClick={() => {
              if (tabs.selectedId === Tabs.IMAGES) {
                printDocument()
              } else {
                setPrintDialogOpen(true)
              }
            }}
          >
            Print
          </Button>
        </div>
      )}
      <div className={css.wideAndTop}>
        <TabList
          {...tabs}
          id="document-tabs-header"
          className={css.docTabs}
          aria-label="Document View Types"
        >
          <Tab {...tabs} id={Tabs.ANNOTATION} className={css.docTab}>
            Translation
          </Tab>
          <Tab {...tabs} id={Tabs.IMAGES} className={css.docTab}>
            Original Text
          </Tab>
          <Tab {...tabs} id={Tabs.INFO} className={css.docTab}>
            Document Info
          </Tab>
        </TabList>
      </div>

      <Button
        id="scroll-top"
        className={scrollTopClass}
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      >
        <RiArrowUpCircleFill size={45} />
        {!isMobile ? <div>Scroll to Top</div> : null}
      </Button>

      <TabPanel
        {...tabs}
        className={css.docTabPanel}
        id={`${Tabs.ANNOTATION}-panel`}
        tabId={Tabs.ANNOTATION}
      >
        <EditWordCheckProvider>
          <TranslationTab doc={doc} />
        </EditWordCheckProvider>
      </TabPanel>

      <TabPanel
        {...tabs}
        className={css.imageTabPanel}
        id={`${Tabs.IMAGES}-panel`}
        tabId={Tabs.IMAGES}
      >
        {pageImagesContent}
      </TabPanel>

      <TabPanel
        {...tabs}
        className={css.imageTabPanel}
        id={`${Tabs.INFO}-panel`}
        tabId={Tabs.INFO}
      >
        {/* Document Info Component */}
        {/* Make sure form provider is around the component */}
        <FormProviderDoc>
          <EditingProvider>
            <DocumentInfo doc={doc} />
          </EditingProvider>
        </FormProviderDoc>
      </TabPanel>

      {/* Hidden Print Design Components */}
      {(() => {
        const showTranslation =
          pendingPrint === Tabs.ANNOTATION ||
          pendingPrint === "annotation-info" ||
          (pendingPrint === null && tabs.selectedId === Tabs.ANNOTATION)
        // The original text is printed alongside the translation, or on its own
        // from the Original Text tab.
        const showImages =
          showTranslation ||
          (pendingPrint === null && tabs.selectedId === Tabs.IMAGES)
        const showGlossary =
          showTranslation && printOptions.includeMorphemeGlossary
        const showMetadata =
          pendingPrint === "annotation-info" ||
          (pendingPrint === null && tabs.selectedId === Tabs.INFO)
        const pageImages =
          doc.translatedPages?.filter((page) => !!page.image) ?? []
        if (!showTranslation && !showImages && !showMetadata) return null
        return (
          <PrintLayout doc={doc} breadcrumbString={breadcrumbString}>
            {showMetadata && (
              <>
                <h2 className={css.printSectionHeading}>
                  Document Information
                  <span className={css.printSectionHeadingRule} />
                </h2>
                <EditingProvider>
                  <DocumentInfo
                    doc={doc}
                    selectedFields={
                      pendingPrint === "annotation-info"
                        ? printOptions.documentInfoFields
                        : undefined
                    }
                  />
                </EditingProvider>
              </>
            )}
            {showImages &&
              pageImages.map((page, i) => (
                <React.Fragment key={i}>
                  {showMetadata && i === 0 && (
                    <div className={css.printPageBreak} />
                  )}
                  <h2 className={css.printSectionHeading}>
                    Original Document
                    <span className={css.printSectionHeadingRule} />
                  </h2>
                  {/* <div className={css.printImageSource}>
                    Image Source: {page.image!.url}
                  </div> */}
                  <img
                    className={pageImageCss.pageImage}
                    src={`${page.image!.url}/full/max/0/default.jpg`}
                    alt={`Manuscript Page ${i + 1}`}
                  />
                </React.Fragment>
              ))}
            {showTranslation && (
              <>
                {(showMetadata || pageImages.length > 0) && (
                  <div className={css.printPageBreak} />
                )}
                <PrintLegend levelOfDetail={levelOfDetail} />
                <h2 className={css.printSectionHeading}>
                  Translation
                  <span className={css.printSectionHeadingRule} />
                </h2>
                <div
                  className={[
                    css.printBodyContent,
                    levelOfDetail >= LevelOfDetail.Pronunciation &&
                      css.printHideParagraphTranslation,
                    levelOfDetail === LevelOfDetail.Pronunciation &&
                      css.printPronunciationMode,
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <EditWordCheckProvider>
                    <FormProvider>
                      <FormProviderParagraph>
                        <DocumentContents
                          doc={doc}
                          levelOfDetail={levelOfDetail}
                          cherokeeRepresentation={printOptions.cherokeeStyle}
                          openDetails={() => {}}
                          wordPanelDetails={{
                            currContents: null,
                            setCurrContents: () => {},
                          }}
                        />
                      </FormProviderParagraph>
                    </FormProvider>
                  </EditWordCheckProvider>
                </div>
              </>
            )}
            {showGlossary && <PrintGlossary />}
          </PrintLayout>
        )
      })()}
      <PrintDialog
        isOpen={printDialogOpen}
        onClose={() => setPrintDialogOpen(false)}
        onPrint={(selection) => {
          setPrintOptions(selection)
          setPrintDialogOpen(false)
          setPendingPrint(selection.printView)
        }}
      />
    </>
  )
}

export const TranslationTab = ({
  doc,
}: {
  doc: Dailp.DocumentFieldsFragment
}) => {
  const [selectedMorpheme, setMorpheme] = useState<BasicMorphemeSegment | null>(
    null
  )

  useEffect(() => {
    selectAndShowContent(null)
  }, [doc.id])

  const [dialogOpen, setDialogOpen] = useState(false)
  const closeDialog = () => setDialogOpen(false)
  const openDetails = (morpheme: BasicMorphemeSegment) => {
    setMorpheme(morpheme)
    setDialogOpen(true)
  }

  const dialog = useDialogState({ animated: true })

  const [selectedSegment, setSelectedSegment] = useState<PanelSegment | null>(
    null
  )

  const selectAndShowContent = (content: PanelSegment | null) => {
    setSelectedSegment(content)

    if (content) {
      dialog.show()
    } else {
      dialog.hide()
    }
  }

  // When the mobile version of the word panel is closed, remove any segment selection.
  useEffect(() => {
    if (!dialog.visible) {
      selectAndShowContent(null)
    }
  }, [dialog.visible])

  // This can now be either a word or paragraph.
  let panelInfo = {
    currContents: selectedSegment,
    setCurrContents: selectAndShowContent,
  }

  const { levelOfDetail, cherokeeRepresentation } = usePreferences()

  const isDesktop = useMediaQuery(mediaQueries.medium)

  return (
    <FormProvider>
      <FormProviderParagraph>
        <DialogOverlay
          className={css.morphemeDialogBackdrop}
          isOpen={dialogOpen}
          onDismiss={closeDialog}
        >
          <DialogContent
            className={css.unpaddedMorphemeDialog}
            aria-label="Segment Details"
          >
            {selectedMorpheme ? (
              <MorphemeDetails
                documentId={doc.id}
                segment={selectedMorpheme}
                hideDialog={closeDialog}
                cherokeeRepresentation={cherokeeRepresentation}
              />
            ) : null}
          </DialogContent>
        </DialogOverlay>

        {!isDesktop && (
          <DialogBackdrop {...dialog} className={drawerBg}>
            <Dialog
              {...dialog}
              as="nav"
              className={css.mobileWordPanel}
              aria-label="Word Panel Drawer"
              preventBodyScroll={true}
            >
              <CommentStateProvider>
                <CommentValueProvider>
                  <PanelLayout
                    segment={panelInfo.currContents}
                    setContent={panelInfo.setCurrContents}
                  />
                </CommentValueProvider>
              </CommentStateProvider>
            </Dialog>
          </DialogBackdrop>
        )}

        <div className={css.contentContainer}>
          <article className={css.annotationContents}>
            <p className={css.topMargin}>
              Use the{" "}
              <span>
                <MdSettings size={32} style={{ verticalAlign: "middle" }} />{" "}
                Settings
              </span>{" "}
              button at the top of the page to change how documents are
              translated.
            </p>
            <DocumentContents
              {...{
                levelOfDetail,
                doc,
                openDetails,
                cherokeeRepresentation,
                wordPanelDetails: panelInfo,
              }}
            />
          </article>
          {selectedSegment && (
            <div className={css.contentSection2}>
              <CommentStateProvider>
                <CommentValueProvider>
                  <PanelLayout
                    segment={panelInfo.currContents}
                    setContent={panelInfo.setCurrContents}
                  />
                </CommentValueProvider>
              </CommentStateProvider>
            </div>
          )}
        </div>
      </FormProviderParagraph>
    </FormProvider>
  )
}

export const DocumentContents = ({
  levelOfDetail,
  doc,
  openDetails,
  cherokeeRepresentation,
  wordPanelDetails,
}: {
  doc: Dailp.DocumentFieldsFragment
  levelOfDetail: LevelOfDetail
  cherokeeRepresentation: Dailp.CherokeeOrthography
  openDetails: (morpheme: any) => void
  wordPanelDetails: PanelDetails
}) => {
  const [result, rerunQuery] = Dailp.useDocumentContentsQuery({
    variables: {
      slug: doc.slug,
      isReference: doc.isReference,
      morphemeSystem: cherokeeRepresentation,
    },
  })

  const docContents = result.data?.document
  const { form, isEditing } = useForm()
  const { paragraphForm, isEditingParagraph } = useParagraphForm()

  useEffect(() => {
    // If the form has been submitted, update the panel's current contents to be the currently selected word
    if (form.submitting) {
      // Update the form's current word
      // wordPanelDetails.setCurrContents(form.values.word)
      console.log("[charlie] Not rerunning query :)")
      // Query of document contents is rerun to ensure frontend and backend are in sync
      // rerunQuery({ requestPolicy: "network-only" })
    } else {
      // If the form was not submitted, make sure to reset the current word of the form to its unmodified state.
      form.update("word", wordPanelDetails.currContents)
    }
    if (paragraphForm.submitting) {
      wordPanelDetails.setCurrContents(paragraphForm.values.paragraph)
      console.log("[charlie] Not rerunning query :)")
      // Query of document contents is rerun to ensure frontend and backend are in sync
      rerunQuery({ requestPolicy: "network-only" })
    } else {
      paragraphForm.update("paragraph", wordPanelDetails.currContents)
    }
  }, [isEditing, isEditingParagraph])

  if (!docContents) {
    return <>Loading...</>
  }

  return (
    <>
      {docContents.translatedPages?.map((seg, i) => (
        <DocumentPage
          key={i}
          segment={seg}
          onOpenDetails={openDetails}
          levelOfDetail={levelOfDetail}
          cherokeeRepresentation={cherokeeRepresentation}
          pageImages={
            doc.translatedPages
              ?.filter((p) => !!p.image)
              .map((p) => p.image!.url) ?? []
          }
          wordPanelDetails={wordPanelDetails}
        />
      ))}
      {docContents.forms?.map((form, i) => (
        <AnnotatedForm
          key={i}
          segment={form}
          onOpenDetails={openDetails}
          levelOfDetail={levelOfDetail}
          cherokeeRepresentation={cherokeeRepresentation}
          pageImages={[]}
          wordPanelDetails={wordPanelDetails}
        />
      ))}
    </>
  )
}

export const DocumentTitleHeader = (p: {
  rootTitle?: string
  rootPath?: string
  breadcrumbs?: readonly Pick<
    Dailp.CollectionChapter["breadcrumbs"][0],
    "name" | "slug"
  >[]
  doc: Dailp.DocumentFieldsFragment
  onPrint?: () => void
}) => {
  const { user } = useUser()
  const userId = useUserId()
  const role = useUserRole()
  return (
    <header className={css.docHeader}>
      {p.breadcrumbs && (
        <Breadcrumbs aria-label="Breadcrumbs">
          {p.breadcrumbs.map((crumb) => (
            <Link href={`${p.rootPath}/${crumb.slug}`} key={crumb.slug}>
              {crumb.name}
            </Link>
          ))}
        </Breadcrumbs>
      )}

      <h1 className={css.docTitle}>
        {p.doc.title}
        {p.doc.date && ` (${p.doc.date.year})`}{" "}
      </h1>

      <div className={css.bottomPadded}>
        {user ? (
          <BookmarkButton
            documentId={p.doc.id}
            isBookmarked={p.doc.bookmarkedOn !== null}
          />
        ) : (
          <></>
        )}
        {p.doc.editedAudio.length === 0 && !isMobile && (
          <div id="no-audio-message">
            <strong>No Audio Available</strong>
          </div>
        )}
        <div className={css.alignRight}>
          {!isMobile && p.onPrint ? (
            <Button onClick={p.onPrint}>Print</Button>
          ) : null}
        </div>
      </div>
      <div id="audio-and-recording-container">
        <div>
          {/* only show document audio to non-editors , editors can see which ones are shown from checkmark*/}
          {p.doc.editedAudio.length > 0 && role !== UserRole.Editor && (
            <>
              <h3>Document Audio:</h3>
              {p.doc.editedAudio.map((audio, index) => (
                <div
                  id={`document-audio-player-${index}`}
                  className={css.audioContainer}
                  key={index}
                >
                  <AudioPlayer
                    contributor={audio.recordedBy?.displayName}
                    recordedAt={
                      audio.recordedAt?.formattedDate
                        ? new Date(audio.recordedAt.formattedDate)
                        : undefined
                    }
                    style={{ flex: 1 }}
                    audioUrl={audio.resourceUrl}
                    showProgress
                  />
                  {!isMobile && (
                    <div>
                      <a href={audio.resourceUrl}>
                        <Button>Download Audio</Button>
                      </a>
                    </div>
                  )}
                </div>
              ))}
            </>
          )}
          {role === UserRole.Contributor && (
            <>
              <h3>User-contributed Audio:</h3>
              {p.doc.userContributedAudio.map(
                (audio, index) =>
                  audio.recordedBy?.id === userId && (
                    <div key={index}>
                      <AudioPlayer
                        contributor={"you"}
                        recordedAt={
                          audio.recordedAt?.formattedDate
                            ? new Date(audio.recordedAt.formattedDate)
                            : undefined
                        }
                        audioUrl={audio.resourceUrl}
                        showProgress
                      />
                    </div>
                  )
              )}
            </>
          )}
          {role === UserRole.Editor && (
            <>
              <h3>User-contributed Audio:</h3>
              {p.doc.userContributedAudio.map((audio, index) => (
                <div
                  id={`user-contributed-document-audio-player-${index}`}
                  className={css.documentAudioContainer}
                  key={index}
                >
                  {role === UserRole.Editor && (
                    <>
                      <DocumentAudioWithCurate
                        contributor={
                          audio.recordedBy?.displayName ?? "Unknown Contributor"
                        }
                        recordedAt={
                          audio.recordedAt?.formattedDate
                            ? new Date(audio.recordedAt.formattedDate)
                            : undefined
                        }
                        documentId={p.doc.id}
                        audio={audio}
                      />
                      {!isMobile && (
                        <div>
                          <a href={audio.resourceUrl}>
                            <Button>Download Audio</Button>
                          </a>
                        </div>
                      )}
                    </>
                  )}
                </div>
              ))}
            </>
          )}
          {(role === UserRole.Editor || role === UserRole.Contributor) && (
            <RecordDocumentAudioPanel document={p.doc} />
          )}
        </div>
      </div>
    </header>
  )
}

/** Button that allows users to bookmark a document */
export const BookmarkButton = (props: {
  documentId: String
  isBookmarked: boolean
}) => {
  const [addBookmarkMutationResult, addBookmarkMutation] =
    Dailp.useAddBookmarkMutation()
  const [removeBookmarkMutationResult, removeBookmarkMutation] =
    Dailp.useRemoveBookmarkMutation()

  // Controls whether bookmark confirmation message is shown
  const [showMessage, setShowMessage] = useState(false) // Hidden by default

  const handleAdd = async () => {
    const result = await addBookmarkMutation({ documentId: props.documentId })
    if (!result.error) setShowMessage(true)
  }

  const handleRemove = async () => {
    await removeBookmarkMutation({ documentId: props.documentId })
    setShowMessage(false)
  }

  return (
    <>
      {props.isBookmarked ? (
        // Displays a "Cancel" button and "Save" button in editing mode.
        <>
          <IconTextButton
            icon={<MdOutlineBookmarkRemove />}
            className={css.BookmarkButton}
            onClick={() => {
              removeBookmarkMutation({ documentId: props.documentId })
              setShowMessage(false)
            }}
          >
            Un-Bookmark
          </IconTextButton>
        </>
      ) : (
        <IconTextButton
          icon={<MdOutlineBookmarkAdd />}
          className={css.BookmarkButton}
          onClick={() => {
            addBookmarkMutation({ documentId: props.documentId })
            setShowMessage(true) // Show bookmark confirmation message
          }}
        >
          Bookmark
        </IconTextButton>
      )}

      {showMessage && (
        <div
          className={css.messageOverlay}
          onClick={() => setShowMessage(false)}
        >
          <div className={css.messageBox} onClick={(e) => e.stopPropagation()}>
            <div className={css.messageContent}>
              <p className={css.messageText}>
                Bookmark added! You can find your bookmarks in your dashboard.
              </p>
              <p className={css.messageSubtext}>
                Go to Dashboard now? (This will open a new tab.)
              </p>

              <div className={css.messageButtonGroup}>
                <a
                  href="/dashboard"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.actionButton}
                  aria-label="Go to Dashboard (opens in a new tab)"
                >
                  Go to Dashboard
                </a>

                <Button
                  className={css.closeButton}
                  onClick={() => setShowMessage(false)}
                  aria-label="Close message"
                >
                  Close
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
