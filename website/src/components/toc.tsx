import React, { Fragment, useEffect, useRef, useState } from "react"
import { UserRole, useUserRole } from "src/auth"
import { CollectionSection } from "src/graphql/dailp"
import {
  Chapter,
  useChapters,
  useFunctions,
} from "src/pages/edited-collections/edited-collection-context"
import { useRouteParams } from "src/renderer/PageShell"
import { chapterRoute } from "src/routes"
import {
  NumberedChapter,
  assignNumbers,
  filterNumberedChapters,
} from "src/utils/toc"
import { DropdownToggle } from "./dropdown-toggle"
import Link from "./link"
import * as css from "./toc.css"

type TOCProps = {
  section: CollectionSection
  chapters: Chapter[]
  prefix?: number[]
  isFiltering?: boolean // Prevent dups when searching similar titles to active chapter
}

// When a user is typing in a requested chapter, this takes over a section
// and genrates the list of filtered chapters
const FilteredTOC = ({ chapterTuple }: { chapterTuple: NumberedChapter[] }) => {
  const { collectionSlug, chapterSlug } = useRouteParams()
  const { onSelect } = useFunctions()

  return (
    <ul className={css.filteredList}>
      {chapterTuple.map(([chapter, index]) => (
        <li key={chapter.slug} className={css.filteredListItem}>
          <Link
            href={chapterRoute(collectionSlug!, chapter.slug)}
            className={
              chapter.slug === chapterSlug ? css.selectedLink : css.link
            }
            onClick={() => onSelect(chapter)}
          >
            {index}. {chapter.title}
          </Link>
        </li>
      ))}
    </ul>
  )
}

const CollectionTOC = () => {
  const userRole = useUserRole()
  const chapters = useChapters()
  const { collectionSlug } = useRouteParams()

  const [searchedChapter, setSearchedChapter] = useState("")

  if (!chapters || !collectionSlug) {
    return null
  }

  const introChapters: Chapter[] = []
  const bodyChapters: Chapter[] = []
  const creditChapters: Chapter[] = []

  // Filter the chapters by their section.
  chapters
    .filter((ch) => ch.indexInParent !== -1)
    .reduce(
      function (result, curr, i) {
        if (curr.section === CollectionSection.Intro) {
          // i != 0 makes sure the landing page (first chapter) does not get added to the table of contents
          result[0]?.push(curr)
        } else if (curr.section === CollectionSection.Body) {
          result[1]?.push(curr)
        } else {
          result[2]?.push(curr)
        }

        return result
      },
      [introChapters, bodyChapters, creditChapters]
    )

  const isUserFiltering = searchedChapter.trim().length > 0

  const tupleIntro = assignNumbers(introChapters, CollectionSection.Intro)
  const tupleBody = assignNumbers(bodyChapters, CollectionSection.Body)
  const tupleCredit = assignNumbers(creditChapters, CollectionSection.Credit)

  const collection = [
    {
      section: CollectionSection.Intro,
      chapters: introChapters,
      numbered: tupleIntro,
      filtered: filterNumberedChapters(tupleIntro, searchedChapter),
    },
    {
      section: CollectionSection.Body,
      chapters: bodyChapters,
      numbered: tupleBody,
      filtered: filterNumberedChapters(tupleBody, searchedChapter),
    },
    {
      section: CollectionSection.Credit,
      chapters: creditChapters,
      numbered: tupleCredit,
      filtered: filterNumberedChapters(tupleCredit, searchedChapter),
    },
  ]

  const canEditTOC = userRole === UserRole.Editor || userRole === UserRole.Admin

  return (
    <>
      {canEditTOC && (
        <a
          href={`/collections/edit-toc?collectionSlug=${collectionSlug}`}
          className={css.editTOCButton}
        >
          Edit TOC
        </a>
      )}

      <input
        className={css.searchBar}
        type="text"
        placeholder="Search by Title..."
        value={searchedChapter}
        onChange={(e) => setSearchedChapter(e.target.value)}
      />

      {collection.map((coll, idx) =>
        coll.chapters.length > 0 ? (
          <Fragment key={idx}>
            {isUserFiltering ? (
              coll.filtered.length > 0 ? (
                <>
                  <h3 className={css.title}>{coll.section}</h3>
                  <FilteredTOC chapterTuple={coll.filtered} />
                </>
              ) : null
            ) : (
              <>
                <h3 className={css.title}>{coll.section}</h3>
                <TOC
                  section={coll.section}
                  chapters={coll.chapters}
                  isFiltering={false}
                />
              </>
            )}
          </Fragment>
        ) : null
      )}
      {isUserFiltering && collection.every((c) => c.chapters.length === 0) && (
        <div className={css.noMatchTextContainer}>
          <p className={css.noMatchText}>No matching chapters found</p>
        </div>
      )}
    </>
  )
}

const TOC = ({
  section,
  chapters,
  prefix = [],
  isFiltering = false,
}: TOCProps) => {
  const { collectionSlug, chapterSlug } = useRouteParams()

  const { onSelect, onToggle, isSelected } = useFunctions()

  // Returns if current route chapter is a subchapter with parent to fix issue with
  // children not being displayed when active
  const isActiveParent = (item: Chapter): boolean =>
    !!item.children?.some(
      (child) => child.slug === chapterSlug || isActiveParent(child)
    )

  const listStyle =
    section === CollectionSection.Body
      ? css.orderedList
      : css.numberedOrderedList

  const listItemStyle =
    section === CollectionSection.Body ? css.listItem : css.numberedListItem

  // Center TOC on selected page
  const selectedRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (selectedRef.current) {
      selectedRef.current.scrollIntoView({
        block: "center",
      })
    }
  }, [chapters, chapterSlug])

  return (
    <>
      <ol
        className={
          prefix.length === 0
            ? listStyle
            : section === CollectionSection.Body
            ? css.nestedList
            : css.nestedOrderedList
        }
      >
        {chapters.map((item, i) => {
          const number = [...prefix, i + 1].join(".")
          const isExpanded = isSelected(item) || isActiveParent(item)
          const hasChildren = !!item.children?.length
          const isCurrent = item.slug === chapterSlug

          return (
            <li key={item.slug} className={listItemStyle}>
              <div
                className={
                  section === CollectionSection.Body ? css.row : css.simpleRow
                }
              >
                {section === CollectionSection.Body && (
                  <span className={css.number}>{number}</span>
                )}
                <div
                  ref={isCurrent ? selectedRef : undefined}
                  className={[
                    css.linkGroup,
                    isCurrent ? css.selectedRow : "",
                  ].join(" ")}
                >
                  <Link
                    href={chapterRoute(collectionSlug!, item.slug)}
                    className={isCurrent ? css.selectedLink : css.link}
                    onClick={() => onSelect(item)}
                  >
                    {item.title}
                  </Link>

                  {hasChildren && !isFiltering ? (
                    <DropdownToggle
                      label=""
                      isOpen={isExpanded}
                      onToggle={() => onToggle(item)}
                    />
                  ) : (
                    <span className={css.toggleSpacer} />
                  )}
                </div>
              </div>

              {!isFiltering && isExpanded && item.children ? (
                <TOC
                  section={section}
                  chapters={item.children}
                  prefix={[...prefix, i + 1]}
                  isFiltering={isFiltering}
                />
              ) : null}
            </li>
          )
        })}
      </ol>
    </>
  )
}

export default CollectionTOC
