import React, { useEffect, useState } from "react"
import { UserRole, useUserRole } from "src/auth"
import { Link } from "src/components"
import { Alert } from "src/components/alert"
import { CollectionSection } from "src/graphql/dailp"
import * as Dailp from "src/graphql/dailp"
import { slugKey, withoutUnassigned } from "src/utils/edit-toc"

const collectionSections = [
  CollectionSection.Intro,
  CollectionSection.Body,
  CollectionSection.Credit,
]

/**
 * Publish menu for a collection chapter of any type (page or document),
 * working like the site menu's (PR #798): the dropdown starts at where the
 * chapter is published, "Move" puts it somewhere else, and "Unpublish" takes
 * it out of the TOC (index -1, like removing it in Edit TOC).
 * Without a chapterSlug (the collection's landing page) there is nothing to
 * publish, so the menu is shown but disabled.
 */
export const ChapterPublishMenu = (props: {
  collectionSlug: string
  chapterSlug?: string
}) => {
  const userRole = useUserRole()
  const [selectedLocation, setSelectedLocation] = useState("")
  const [isSaving, setIsSaving] = useState(false)
  const [, moveChapter] = Dailp.useMoveCollectionChapterMutation()
  const [, removeChapter] = Dailp.useRemoveCollectionChapterMutation()

  // Always check the server: cached copies miss edits made in Edit TOC
  const [{ data }, refetchCollection] = Dailp.useEditedCollectionQuery({
    variables: { slug: props.collectionSlug },
    requestPolicy: "cache-and-network",
  })

  const collectionChapters = data?.editedCollection?.chapters
  const chaptersInToc = withoutUnassigned(collectionChapters ?? [])
  const chapterSlug = props.chapterSlug
  // Compared with slugKey: GraphQL slugs are dashed, paths may use either form
  const chapterRow = chapterSlug
    ? collectionChapters?.find(
        (ch) => slugKey(ch.slug) === slugKey(chapterSlug)
      )
    : undefined
  const isLanding = !chapterSlug
  const isChapterInToc =
    !!chapterRow && chaptersInToc.some((ch) => ch.id === chapterRow.id)
  const isPublished = isLanding || isChapterInToc

  // Location values: "section:<Section>" is the end of that section,
  // "parent:<id>" is the last subchapter of <id>
  const isSameParentPath = (
    parentPath: readonly string[],
    path: readonly string[]
  ) =>
    path.length === parentPath.length + 1 &&
    parentPath.every((part, i) => path[i] === part)

  // Where the chapter is published now, in the same form as the dropdown
  const currentParent =
    chapterRow && chapterRow.path.length > 2
      ? chaptersInToc.find((ch) => isSameParentPath(ch.path, chapterRow.path))
      : undefined
  const currentLocation = !isChapterInToc
    ? ""
    : currentParent
    ? `parent:${currentParent.id}`
    : `section:${chapterRow!.section}`

  // Start the dropdown at the current location, and follow it after changes
  useEffect(() => {
    setSelectedLocation(currentLocation)
  }, [currentLocation])

  if (userRole !== UserRole.Editor) return null

  const isLocationSelected = selectedLocation !== ""
  const editTocHref = `/collections/edit-toc?collectionSlug=${slugKey(
    props.collectionSlug
  )}`

  const parentFor = (location: string) =>
    location.startsWith("parent:")
      ? chaptersInToc.find((ch) => ch.id === location.slice("parent:".length))
      : undefined

  // Any chapter in the TOC can be a parent, except this one and its own
  // subchapters. Listed in TOC order (each path level compared by its index).
  const indexByPath = new Map(
    chaptersInToc.map((ch) => [ch.path.join("."), ch.indexInParent])
  )
  const parentOptions = chaptersInToc
    .filter(
      (ch) =>
        !chapterRow || !chapterRow.path.every((part, i) => ch.path[i] === part)
    )
    .sort((a, b) => {
      if (a.section !== b.section)
        return (
          collectionSections.indexOf(a.section) -
          collectionSections.indexOf(b.section)
        )
      for (let i = 1; i < Math.min(a.path.length, b.path.length); i++) {
        if (a.path[i] !== b.path[i])
          return (
            (indexByPath.get(a.path.slice(0, i + 1).join(".")) ?? 0) -
            (indexByPath.get(b.path.slice(0, i + 1).join(".")) ?? 0)
          )
      }
      return a.path.length - b.path.length
    })

  // Publishing and moving are the same call: put the chapter (and its
  // subchapters) at the end of the selected location
  const publishOrMove = async () => {
    if (!chapterRow) return
    const parent = parentFor(selectedLocation)
    const section = parent
      ? parent.section
      : (selectedLocation.slice("section:".length) as CollectionSection)
    const siblingCount = chaptersInToc.filter(
      (ch) =>
        ch.id !== chapterRow.id &&
        (parent
          ? isSameParentPath(parent.path, ch.path)
          : ch.path.length === 2 && ch.section === section)
    ).length

    setIsSaving(true)
    const result = await moveChapter({
      chapterId: chapterRow.id,
      section,
      parentId: parent?.id ?? null,
      indexInParent: siblingCount + 1,
    })
    setIsSaving(false)
    if (result.error)
      alert(
        `Failed to ${
          isPublished ? "move" : "publish"
        } chapter: ${result.error.message.replace("[GraphQL] ", "")}`
      )
    refetchCollection({ requestPolicy: "network-only" })
  }

  const unpublish = async () => {
    if (!chapterRow) return
    setIsSaving(true)
    const result = await removeChapter({ chapterId: chapterRow.id })
    setIsSaving(false)
    if (result.error)
      alert(
        `Failed to unpublish chapter: ${result.error.message.replace(
          "[GraphQL] ",
          ""
        )}`
      )
    refetchCollection({ requestPolicy: "network-only" })
  }

  const handleClick = (action: "publish" | "unpublish") => {
    const verb =
      action === "unpublish" ? "unpublish" : isPublished ? "move" : "publish"
    const note =
      action === "unpublish"
        ? " It and any subchapters under it will be removed from the table of contents."
        : verb === "move"
        ? " Its subchapters will move with it."
        : ""
    if (
      !window.confirm(`Are you sure you want to ${verb} this chapter?${note}`)
    )
      return
    if (action === "publish") publishOrMove()
    else unpublish()
  }

  return (
    <div>
      {!isLanding &&
        collectionChapters !== undefined && // Wait to avoid a flash
        !isChapterInToc && (
          <Alert>
            This chapter is unpublished. To publish it, add it to the table of
            contents in <Link href={editTocHref}>Edit TOC</Link>, or choose a
            location below.
          </Alert>
        )}
      <label>
        Set Page Location:
        <select
          value={selectedLocation}
          onChange={(e) => setSelectedLocation(e.target.value)}
        >
          {!isPublished && <option value="">None</option>}
          {collectionSections.map((section) => (
            <option key={section} value={`section:${section}`}>
              {section} section
            </option>
          ))}
          {parentOptions.map((ch) => (
            <option key={ch.id} value={`parent:${ch.id}`}>
              {"  ".repeat(ch.path.length - 2)}Under: {ch.title}
            </option>
          ))}
        </select>
      </label>
      <button
        onClick={() => handleClick("publish")}
        disabled={
          isSaving ||
          !chapterRow ||
          !isLocationSelected ||
          selectedLocation === currentLocation
        }
      >
        {isSaving ? "Saving..." : isPublished ? "Move" : "Publish"}
      </button>
      {isPublished && (
        <button
          onClick={() => handleClick("unpublish")}
          disabled={isSaving || !chapterRow}
        >
          Unpublish
        </button>
      )}
      {isLanding && (
        <p>This is the collection's landing page, so it's always shown.</p>
      )}
      {!isLanding && collectionChapters && !chapterRow && (
        <p>
          This page isn't a chapter of the collection, so it can't be published
          here. Create it as a chapter in{" "}
          <Link href={editTocHref}>Edit TOC</Link>.
        </p>
      )}
    </div>
  )
}
