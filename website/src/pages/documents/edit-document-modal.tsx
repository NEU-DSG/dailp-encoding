import { plugins } from "@citation-js/core"
import type React from "react"
import { Dispatch, SetStateAction, useEffect, useMemo, useState } from "react"
import DatePicker from "react-date-picker"
import { FiInfo } from "react-icons/fi/index"
import TextareaAutosize from "react-textarea-autosize"
import { v4 as uuidv4 } from "uuid"
import { Button } from "src/components"
import { InfoTooltip } from "src/components/info-tooltip"
import * as Dailp from "src/graphql/dailp"
import { UserRole, useUserRole } from "../../auth"
import { useTagSelector } from "../../hooks/use-tag-selector"
import Cite from "../../utils/citation-config"
import { buildCitationMetadata } from "../../utils/document-metadata"
import { Dropdown } from "./dropdown"
import * as styles from "./edit-document-modal.css"
import { useEditing } from "./editing-context"
import { TagSelector } from "./tag-selector"

export type EditDocumentModalProps = {
  isOpen: boolean
  onClose: () => void
  onSubmit: (data: any) => void
  documentMetadata: Dailp.AnnotatedDoc
  initialCiteFormat?: string
}

export interface FormContributor extends Dailp.Contributor {
  details: Dailp.ContributorDetails | null
  isNew: boolean
  isVisible: boolean | false
}

// year month day as string
function getDateString(date: Date | null): string | undefined {
  if (!date) return undefined

  const year = date.getFullYear()
  const month = (date.getMonth() + 1).toString().padStart(2, "0")
  const day = date.getDate().toString().padStart(2, "0")

  return `${year}/${month}/${day}`
}

// Citation formats for dropdown (mapped from display name to name Cite expects)
export const formatMap: Record<string, string> = {
  APA: "apa",
  Vancouver: "vancouver",
  Harvard: "harvard1",
}

// Get citation format display name
function getDisplayName(code: string) {
  return Object.keys(formatMap).find((key) => formatMap[key] === code) ?? code
}

// Tool tips for metadata types
const TOOLTIP_TEXT = {
  date: "Date that the physical resource we are translated here was created.",
  docType:
    "Distinguishes resources by describing the nature of this resource's content. Please use format and genre for more information.",
  format: "File type for this digital version of the resource.",
  contributors:
    "People who work to create the resources on the site, labelled by the types of contributions they made.",
  keywords:
    "Main words that represent this resource’s content. This helps to improve searching on our site, but can also be a good place to gain context for the resource.",
  subjectHeadings:
    "Topic or main concept of this resource’s content, including Indigenous knowledge practices.",
  spatialCoverage:
    "Locations, dates, and/or time periods that appear throughout this resource.",
}

// Reusable approved tags lists
const approvedKeywords = [
  "Colonialism",
  "Government",
  "Politics",
  "History",
  "Culture",
  "Law",
  "Constitution",
  "Indigenous Rights",
  "Treaty",
  "Land Rights",
  "Self-Determination",
  "Tribal Governance",
]

const approvedLanguages = [
  "Mandarin Chinese",
  "English",
  "Cherokee",
  "Hindi",
  "Spanish",
  "French",
  "Arabic",
  "Bengali",
  "Portuguese",
  "Navajo",
  "Cree",
  "Sioux",
  "Chippewa",
]

const approvedSpatialCoverages = [
  "New Echota, GA",
  "Tennessee, USA",
  "Boston, MA",
  "New York City, NY",
  "Los Angeles, CA",
  "Tokyo, Japan",
  "Beijing, China",
  "Paris, France",
  "Dubai, UAE",
]

// Define as type to pass to cancel button
type BackupStateType = null | {
  title: string
  date: Date | null
  format: Dailp.Format["name"]
  genre: Dailp.Genre["name"]
  contributors: FormContributor[]
  creator: Dailp.Creator[]
  keywords: Dailp.Keyword[]
  subjectHeadings: Dailp.SubjectHeading[]
  languages: Dailp.Language[]
  spatialCoverages: Dailp.SpatialCoverage[]
}

export const EditDocumentModal: React.FC<EditDocumentModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  documentMetadata,
  initialCiteFormat = "apa",
}: EditDocumentModalProps) => {
  const { isEditing, setIsEditing } = useEditing()

  // Only render the modal when isOpen is true
  if (!isOpen) return null

  const handleDateChange = (e: any) => {
    const selectedDateValue = e as Date

    if (selectedDateValue) {
      setDate(selectedDateValue)

      const selectedDay = selectedDateValue.getDate()
      const selectedMonth = selectedDateValue.getMonth() + 1
      const selectedYear = selectedDateValue.getFullYear()

      setDay(selectedDay)
      setMonth(selectedMonth)
      setYear(selectedYear)
    }
  }

  const userRole = useUserRole()
  const isContributor = userRole === UserRole.Contributor

  // Memoize extracted names from metadata so they update when documentMetadata changes
  const keywordStrings = useMemo(
    () => (documentMetadata.keywords ?? []).map((k) => k.name),
    [documentMetadata.keywords]
  )

  const languageStrings = useMemo(
    () => (documentMetadata.languages ?? []).map((l) => l.name),
    [documentMetadata.languages]
  )

  const subjectHeadingStrings = useMemo(
    () => (documentMetadata.subjectHeadings ?? []).map((sh) => sh.name),
    [documentMetadata.subjectHeadings]
  )

  const spatialCoverageStrings = useMemo(
    () => (documentMetadata.spatialCoverage ?? []).map((sc) => sc.name),
    [documentMetadata.spatialCoverage]
  )

  const [title, setTitle] = useState(documentMetadata.title ?? "")

  const [date, setDate] = useState<Date | null>(null)
  const [day, setDay] = useState<Number>()
  const [month, setMonth] = useState<Number>()
  const [year, setYear] = useState<Number>()

  const [creator, setCreator] = useState(documentMetadata.creators ?? [])
  const [associatedPeople, setAssociatedPeople] = useState(
    documentMetadata.associatedPeople ?? []
  )
  const [keywords, setKeywords] = useState(documentMetadata.keywords ?? [])
  const [freeKeyword, setFreeKeyword] = useState("")
  const [languages, setLanguages] = useState(documentMetadata.languages ?? [])
  const [spatialCoverage, setSpatialCoverage] = useState(
    documentMetadata.spatialCoverage ?? []
  )
  const [subjectHeadings, setSubjectHeadings] = useState(
    documentMetadata.subjectHeadings ?? []
  )

  const [contributors, setContributors] = useState<FormContributor[]>(() =>
    (documentMetadata.contributors ?? []).map((c) => ({
      ...c,
      isNew: false,
      isVisible: c.details?.isVisible ?? false,
      details: c.details ? { ...c.details } : null,
    }))
  )

  // Changes for pulling and creating new subject headings
  const [{ data: allSubjectsData }, refetchSubjects] =
    Dailp.useAllSubjectHeadingsQuery()
  const [, createSubjectMutation] = Dailp.useCreateSubjectHeadingMutation()

  const [selectedSubjects, setSelectedSubjects] = useState<
    Dailp.SubjectHeadingUpdate[]
  >(
    documentMetadata.subjectHeadings?.map((s) => ({
      id: s.id,
      name: s.name,
    })) ?? []
  )

  // For the subject heading input field
  const [newSubjectName, setNewSubjectName] = useState("")

  // For tag selector, used for newly added subject headings that are blue
  const [newSubjectNames, setNewSubjectNames] = useState<Set<string>>(new Set())

  // Grab just strings from the db
  const approvedSubjectNames = useMemo(() => {
    return allSubjectsData?.allSubjectHeadings?.map((h) => h.name) ?? []
  }, [allSubjectsData])

  // Mutation call to add new subjects
  const handleCreateSubject = async () => {
    const nameToAdd = newSubjectName.trim()
    if (!nameToAdd) return

    const subjectSelected = selectedSubjects.some(
      (s) => s.name.toLowerCase() === nameToAdd.toLowerCase()
    )
    const subjectInDatabase = allSubjectsData?.allSubjectHeadings?.find(
      (h) => h.name.toLowerCase() === nameToAdd.toLowerCase()
    )

    if (!subjectSelected) {
      if (subjectInDatabase) {
        setSelectedSubjects((prev) => [
          ...prev,
          { id: subjectInDatabase.id, name: subjectInDatabase.name },
        ])
      } else {
        const tempId = uuidv4()
        setSelectedSubjects((prev) => [
          ...prev,
          { id: tempId, name: nameToAdd },
        ])

        await createSubjectMutation({
          name: nameToAdd,
          status: Dailp.ApprovalStatus.Approved,
        })

        refetchSubjects({ requestPolicy: "network-only" })
      }
    }
    setNewSubjectName("")
    setNewSubjectNames((prev) => new Set(prev).add(nameToAdd))
  }

  // const [description, setDescription] = useState(documentMetadata.description ?? "")
  const [genre, setGenre] = useState(documentMetadata.genre?.name ?? "")
  const [format, setFormat] = useState(documentMetadata.format?.name ?? "")

  // Query IIIF link for format type of this document
  const [{ data: iiifData }] = Dailp.useIiifSourceForDocumentMetadataQuery({
    variables: { documentId: documentMetadata.id },
    pause: !documentMetadata.id,
  })
  const [iiifFormat, setIiifFormat] = useState<string>("")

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

  // const [pages, setPages] = useState(documentMetadata.pages ?? "")
  // const [source, setSource] = useState(documentMetadata.source ?? "")
  // const [doi, setDOI] = useState(documentMetadata.doi ?? "")

  // For initializing new contributors who may not have a role yet
  type MaybeContributorRole = Dailp.ContributorRole | null

  const [newContributors, setNewContributors] = useState<Set<string>>(new Set())

  const [tempName, setTempName] = useState("")
  const [tempRole, setTempRole] = useState<MaybeContributorRole>(null)
  const [tempVisible, setTempVisible] = useState(false)

  const contributorRoles = Object.values(Dailp.ContributorRole)

  const [creatorInput, setCreatorInput] = useState(
    documentMetadata.creators?.map((c) => c.name).join(", ") ?? ""
  )

  const [associatedPeopleInput, setAssociatedPeopleInput] = useState(
    documentMetadata.associatedPeople?.map((p) => p.name).join(", ") ?? ""
  )

  const [citation, setCitation] = useState("")

  // Initialize citation format from localStorage or default to "apa"
  const [citeFormat, setCiteFormat] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("preferredCitationFormat") || "apa"
    }
    return "apa"
  })

  // Generate citation from document metadata and selected format (APA by default)
  useEffect(() => {
    const hasTemplate = !!plugins?.config
      ?.get?.("csl")
      ?.templates?.has?.(citeFormat)
    console.log("Using template:", citeFormat, "exists?", hasTemplate)

    try {
      // Create text citation using selected format
      const docCitation = new Cite(docMetadata).format("bibliography", {
        format: "text",
        template: citeFormat || "apa",
        lang: "en-US",
        type: "document",
      })
      console.log("Using citeFormat:", citeFormat)
      console.log("Generated citation:", docCitation)
      setCitation(docCitation)
    } catch (err) {
      console.error("Citation formatting failed:", err)
      setCitation("Error generating citation")
    }
  }, [citeFormat, documentMetadata]) // Re-run everytime format or metadata changes

  // Initialize tag selectors with memoized strings
  const {
    tags: selectedKeywords,
    newTags: newKeywords,
    addTag: addKeyword,
    removeTag: removeKeyword,
  } = useTagSelector(keywordStrings, approvedKeywords)

  const {
    tags: selectedSubjectHeadings,
    newTags: newHeadings,
    addTag: addHeading,
    removeTag: removeHeading,
  } = useTagSelector(subjectHeadingStrings)

  const {
    tags: selectedLanguages,
    newTags: newLanguages,
    addTag: addLanguage,
    removeTag: removeLanguage,
  } = useTagSelector(languageStrings, approvedLanguages)

  const {
    tags: selectedSpatialCoverages,
    newTags: newCoverages,
    addTag: addCoverage,
    removeTag: removeCoverage,
  } = useTagSelector(spatialCoverageStrings, approvedSpatialCoverages)

  const [backupState, setBackupState] = useState<BackupStateType>(null)

  // Check if user has made any changes to the metadata
  function haveModalChanges() {
    return (
      title !== backupState!.title ||
      getDateString(date) !== getDateString(backupState!.date) ||
      format !== backupState!.format ||
      genre !== backupState!.genre ||
      haveCreatorsChanges() ||
      haveContributorsChanges() ||
      haveKeywordsChanges() ||
      haveSubjectHeadingsChanges() ||
      haveLanguagesChanges() ||
      haveSpatialCoverageChanges() ||
      haveAssociatedPeopleChanges()
    )
  }

  // Check if there were changes to creators
  function haveCreatorsChanges() {
    if (!backupState) {
      throw new Error("Backup state does not exist.")
    }

    // If lengths differ, then there are changes
    if (creator.length != backupState.creator.length) {
      return true
    }

    // Check if each creator name is the same as the backup state creator name
    for (let i = 0; i < creator.length; i++) {
      // If names aren't the same, then there are changes
      if (creator[i]?.name != backupState.creator[i]?.name) {
        return true
      }
    }

    // Return false if no changes
    return false
  }

  // Check if there were changes to contributors
  function haveContributorsChanges() {
    if (!backupState) {
      throw new Error("Backup state does not exist.")
    }

    // If lengths differ, then there are changes
    if (contributors.length != backupState.contributors.length) {
      return true
    }

    // Check if each creator name is the same as the backup state creator name
    for (let i = 0; i < contributors.length; i++) {
      // If names, roles, or visibility aren't the same, then there are changes
      if (
        contributors[i]?.name != backupState.contributors[i]?.name ||
        contributors[i]?.role != backupState.contributors[i]?.role ||
        contributors[i]?.isVisible != backupState.contributors[i]?.isVisible
      ) {
        return true
      }
    }

    // Return false if no changes
    return false
  }

  // Check if there were changes to keywords
  function haveKeywordsChanges() {
    if (!backupState) {
      throw new Error("Backup state does not exist.")
    }

    // If lengths differ, then there are changes
    if (selectedKeywords.length != backupState.keywords.length) {
      return true
    }

    // Check if each keyword name is the same as the backup state keyword name
    for (let i = 0; i < selectedKeywords.length; i++) {
      // If names aren't the same, then there are changes
      if (selectedKeywords[i] != backupState.keywords[i]?.name) {
        return true
      }
    }

    // Return false if no changes
    return false
  }

  // Check if there were changes to subject headings
  function haveSubjectHeadingsChanges() {
    if (!backupState) {
      throw new Error("Backup state does not exist.")
    }

    // If lengths differ, then there are changes
    if (selectedSubjects.length != backupState.subjectHeadings.length) {
      return true
    }

    // Check if each subject heading name is the same as the backup state subject heading name
    for (let i = 0; i < selectedSubjects.length; i++) {
      // If names aren't the same, then there are changes
      if (selectedSubjects[i] != backupState.subjectHeadings[i]?.name) {
        return true
      }
    }

    // Return false if no changes
    return false
  }

  // Check if there were changes to subject headings
  function haveLanguagesChanges() {
    if (!backupState) {
      throw new Error("Backup state does not exist.")
    }

    // If lengths differ, then there are changes
    if (selectedLanguages.length != backupState.languages.length) {
      return true
    }

    // Check if each language name is the same as the backup state language name
    for (let i = 0; i < selectedLanguages.length; i++) {
      // If names aren't the same, then there are changes
      if (selectedLanguages[i] != backupState.languages[i]?.name) {
        return true
      }
    }

    // Return false if no changes
    return false
  }

  // Check if there were changes to subject headings
  function haveSpatialCoverageChanges() {
    if (!backupState) {
      throw new Error("Backup state does not exist.")
    }

    // If lengths differ, then there are changes
    if (
      selectedSpatialCoverages.length != backupState.spatialCoverages.length
    ) {
      return true
    }

    // Check if each spatial coverage name is the same as the backup state spatial coverage name
    for (let i = 0; i < selectedSpatialCoverages.length; i++) {
      // If names aren't the same, then there are changes
      if (
        selectedSpatialCoverages[i] != backupState.spatialCoverages[i]?.name
      ) {
        return true
      }
    }

    // Return false if no changes
    return false
  }
  
  // Check if there were changes to associated people
  function haveAssociatedPeopleChanges() {
    if (!backupState) {
      throw new Error("Backup state does not exist.")
    }

    // Parse the raw input the same way it's parsed on blur/submit,
    // so un-blurred edits are still detected
    const currentNames = associatedPeopleInput
      .split(",")
      .map((p) => p.trim())
      .filter((p) => p.length > 0)

    // If lengths differ, then there are changes
    if (currentNames.length != backupState.associatedPeople.length) {
      return true
    }

    // Check if each name is the same as the backup state name
    for (let i = 0; i < currentNames.length; i++) {
      if (currentNames[i] != backupState.associatedPeople[i]?.name) {
        return true
      }
    }

    // Return false if no changes
    return false
  }

  useEffect(() => {
    if (isOpen) {
      setBackupState({
        title,
        date,
        //description,
        format,
        genre,
        // pages,
        creator: [...creator],
        //source,
        //doi,
        contributors,
        keywords: [...keywords],
        subjectHeadings: [...subjectHeadings],
        languages: [...languages],
        spatialCoverages: [...spatialCoverage],
        associatedPeople: [...associatedPeople],
      })
    }
  }, [isOpen])

  // Reset state when modal opens or documentMetadata changes
  useEffect(() => {
    const dm = documentMetadata

    // Convert documentMetadata date to Date object
    let dateObj = null
    if (dm.date) {
      if (typeof dm.date === "object" && "year" in dm.date) {
        const year = dm.date.year
        const month = (dm.date.month || 1) - 1
        const day = dm.date.day || 1
        dateObj = new Date(year, month, day)
      }
    }
    setDate(dateObj)

    setTitle(dm.title ?? "")
    setFormat(dm.format?.name ?? iiifFormat ?? "")
    setGenre(dm.genre?.name ?? "")
    setCreator(dm.creators ?? [])
    setCreatorInput(dm.creators?.map((c) => c.name).join(", ") ?? "")
    setAssociatedPeople(dm.associatedPeople ?? [])
    setAssociatedPeopleInput(
      dm.associatedPeople?.map((p) => p.name).join(", ") ?? ""
    )
    setKeywords(dm.keywords ?? [])
    setLanguages(dm.languages ?? [])
    setSubjectHeadings(dm.subjectHeadings ?? [])
    setSpatialCoverage(dm.spatialCoverage ?? [])

    const formattedContributors = (dm.contributors ?? []).map((c) => ({
      ...c,
      isNew: false,
      isVisible: c.details?.isVisible ?? false,
      details: c.details ? { ...c.details } : null,
    }))

    setContributors(formattedContributors)
    setNewContributors(new Set())

    // Reset temp form fields
    setTempName("")
    setTempRole(null)
    setTempVisible(false)

    setBackupState({
      title: dm.title ?? "",
      date: dateObj,
      // description,
      format: dm.format?.name ?? "",
      genre: dm.genre?.name ?? "",
      // pages,
      creator: [...(dm.creators ?? [])],
      // source,
      // doi,
      contributors: formattedContributors.map((c) => ({ ...c })),
      keywords: [...(dm.keywords ?? [])],
      subjectHeadings: [...(dm.subjectHeadings ?? [])],
      languages: [...(dm.languages ?? [])],
      spatialCoverages: [...(dm.spatialCoverage ?? [])],
      associatedPeople: [...(dm.associatedPeople ?? [])],
    })
  }, [documentMetadata, iiifFormat])

  const addContributor = (
    name: string,
    role: Dailp.ContributorRole,
    isVisible: boolean
  ) => {
    if (!name || !role) return

    const newContributor: FormContributor = {
      id: uuidv4(),
      name,
      role,
      isVisible,
      isNew: true,
      details: null,
    }

    setContributors((prev) => [...prev, newContributor])

    const label = `${name} (${role})`
    setNewContributors((prev) => new Set(prev).add(label))

    // Reset temp form fields
    setTempName("")
    setTempRole(null)
    setTempVisible(false)
  }

  const removeContributor = (index: number) => {
    const removedContributor = contributors[index]
    if (!removedContributor) return
    const label = `${removedContributor.name} (${removedContributor.role})`
    setContributors((prev) => prev.filter((_, i) => i !== index))
    setNewContributors((prev) => {
      const copy = new Set(prev)
      copy.delete(label)
      return copy
    })
  }

  const creatorStrings = useMemo(
    () => (creator ?? []).map((cr) => cr.name),
    [documentMetadata.creators]
  )

  const docMetadata = useMemo(
    () =>
      buildCitationMetadata({
        title,
        creator: creatorStrings,
        date: getDateString(date),
        // source,
        // pages,
        type: format.toLowerCase() || "document",
        // doi,
      }),
    [title, creator, date, format]
  )

  useEffect(() => {
    try {
      const docCitation = new Cite(docMetadata).format("bibliography", {
        format: "text",
        template: citeFormat.toLowerCase() || "apa",
        lang: "en-US",
      })
      setCitation(docCitation)
    } catch {
      setCitation("Error generating citation")
    }
  }, [citeFormat, docMetadata])

  const cancelEdits = () => {
    if (!backupState) return

    setTitle(backupState.title)
    setDate(backupState.date)
    //setDescription(backupState.description)
    setGenre(backupState.genre)
    setFormat(backupState.format)
    //setPages(backupState.pages)
    setCreator(backupState.creator)
    setAssociatedPeople(backupState.associatedPeople)
    setAssociatedPeopleInput(
      backupState.associatedPeople.map((p) => p.name).join(", ")
    )
    setKeywords(backupState.keywords)
    setLanguages(backupState.languages)
    setSubjectHeadings(backupState.subjectHeadings)
    setSpatialCoverage(backupState.spatialCoverages)
    //setSource(backupState.source)
    //setDOI(backupState.doi)

    // Tags reset handled by reinitialization on modal open
    setContributors(backupState.contributors)

    // Reset new contributors tracking
    setNewContributors(new Set())

    // Reset temp form fields
    setTempName("")
    setTempRole(null)
    setTempVisible(false)

    setIsEditing(false)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    // Format date for submission
    let dateValue: { year: number; month: number; day: number } | null = null
    if (date) {
      dateValue = {
        year: date.getFullYear(),
        month: date.getMonth() + 1,
        day: date.getDate(),
      }
    }

    // Format genre for submission
    const formatToSubmit = format ? { id: uuidv4(), name: format } : undefined

    // Format genre for submission
    const genreToSubmit = genre ? { id: uuidv4(), name: genre } : undefined

    // Keywords to be submitted
    const keywordsToSubmit = selectedKeywords.map((name) => {
      // Find existing keyword by name to get id, otherwise generate new UUID
      const existing = keywords.find((k) => k.name === name)
      return {
        id: existing?.id ?? uuidv4(),
        name,
        //status: existing?.status ?? Dailp.ApprovalStatus.Approved, // If part of the editing form, can assume that keywords are approved (for now)
      }
    })

    // Subject Headings to be submitted
    const subjectHeadingsToSubmit = selectedSubjects.map((s) => ({
      id: s.id,
      name: s.name,
    }))

    // Languages to be submitted
    const languagesToSubmit = selectedLanguages.map((name) => {
      // Find existing languages by name to get id, otherwise generate new UUID
      const existing = languages.find((l) => l.name === name)
      return {
        id: existing?.id ?? uuidv4(),
        name,
        //status: existing?.status ?? Dailp.ApprovalStatus.Approved,
      }
    })

    // Spatial coverages to be submitted
    const spatialCoverageToSubmit = selectedSpatialCoverages.map((name) => {
      // Find existing spatial coverages by name to get id, otherwise generate new UUID
      const existing = spatialCoverage.find((sc) => sc.name === name)
      return {
        id: existing?.id ?? uuidv4(),
        name,
        //status: existing?.status ?? Dailp.ApprovalStatus.Approved,
      }
    })

    // Associated people to be submitted
    const associatedPeopleToSubmit = associatedPeopleInput
      .split(",")
      .map((p) => p.trim())
      .filter((p) => p.length > 0)
      .map((name) => ({
        id: uuidv4(),
        name,
      }))

    // Update local state for metadata
    // setKeywords(keywordsToSubmit)
    // setSubjectHeadings(subjectHeadingsToSubmit)
    // setLanguages(languagesToSubmit)
    // setSpatialCoverage(spatialCoverageToSubmit)

    // Build updated document metadata object
    const updatedMetadata = {
      title,
      date: dateValue,
      format: formatToSubmit,
      genre: genreToSubmit,
      creator,
      contributors,
      keywords: keywordsToSubmit,
      subjectHeadings: subjectHeadingsToSubmit,
      languages: languagesToSubmit,
      spatialCoverage: spatialCoverageToSubmit,
      associatedPeople: associatedPeopleToSubmit,
      citeFormat: citeFormat,
    }

    // Update backup state to new submitted state
    // setBackupState({
    //   title,
    //   date,
    //   creator: [...creator],
    //   contributors: [...contributors],
    //   keywords: keywordsToSubmit,
    //   subjectHeadings: subjectHeadingsToSubmit,
    //   languages: languagesToSubmit,
    //   spatialCoverages: spatialCoverageToSubmit,
    // })

    // setIsEditing(false)
    onSubmit(updatedMetadata)
    // onClose()
  }

  // Pass UUID of the keyword
  return (
    <div className={styles.overlay}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <h2 className={styles.title}>Editing Document Information</h2>
        <p className={styles.subtitle}>* indicates a required field</p>

        <form onSubmit={handleSubmit}>
          <div className={styles.formGrid}>
            <div className={styles.fieldGroup}>
              <label className={styles.label}>Title*</label>
              <input
                type="text"
                className={styles.input}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={!isEditing}
              />
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.label}>
                Date Created <InfoTooltip content={TOOLTIP_TEXT.date} />
              </label>
              <DatePicker
                onChange={(newDate: any) => setDate(newDate)}
                value={date}
                format="MM-dd-y"
                disabled={!isEditing} // change to !(userRole == UserRole.Editor)
              />
            </div>
          </div>

          {/*
            <div className={styles.fullWidthGroup}>
              <label className={styles.label}>Description</label>
              <TextareaAutosize
                className={styles.input}
                value={description}
                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
                  setDescription(e.target.value)
                }              
                minRows={1}
                maxRows={10}
                disabled={!isEditing}
              />
            </div>
              */}

          <div className={styles.formGrid}>
            <div className={styles.fieldGroup}>
              <label className={styles.label}>
                Document Type <InfoTooltip content={TOOLTIP_TEXT.docType} />
              </label>
              <input
                type="text"
                className={styles.input}
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                disabled={!isEditing}
              />
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.label}>
                Format <InfoTooltip content={TOOLTIP_TEXT.format} />
              </label>
              <input
                type="text"
                className={styles.input}
                value={format}
                onChange={(e) => setFormat(e.target.value)}
                disabled={!isEditing}
              />
            </div>
          </div>

          {/* 
              <div className={styles.fieldGroup}>
                <label className={styles.label}>Pages (start page, end page)</label>
                <input
                  type="text"
                  className={styles.input}
                  value={pages}
                  onChange={(e) => setPages(e.target.value)}
                  disabled={!isEditing}
                />
              </div>
              */}

          <div className={styles.fieldGroup}>
            <label className={styles.label}>
              Creator (separate by ',' if multiple)
            </label>
            <input
              type="text"
              className={styles.input}
              value={creatorInput}
              onChange={(e) => setCreatorInput(e.target.value)}
              onBlur={(e) => {
                // Parse and set creators when user leaves the field
                setCreator(
                  e.target.value
                    .split(",")
                    .map((c) => c.trim())
                    .filter((c) => c.length > 0)
                    .map((name) => ({
                      id: uuidv4(),
                      name,
                    }))
                )
              }}
              disabled={!isEditing}
            />
          </div>

          <TagSelector
            label="Contributors"
            selectedTags={contributors.map((c) => `${c.name} (${c.role})`)}
            approvedTags={[]}
            newTags={newContributors}
            onAdd={() => {}}
            onRemove={isEditing ? removeContributor : undefined}
            addButtonLabel="Add Contributor"
            customForm={
              isEditing ? (
                <div className={styles.fullWidthGroup}>
                  <input
                    type="text"
                    placeholder="Contributor name"
                    value={tempName}
                    onChange={(e) => setTempName(e.target.value)}
                    className={styles.input}
                  />
                  <select
                    value={tempRole ?? ""}
                    onChange={(e) => {
                      const val = e.target.value
                      setTempRole(
                        val === "" ? null : (val as Dailp.ContributorRole)
                      )
                    }}
                  >
                    {/* Show display name for role */}
                    <option value="">Select role</option>
                    {contributorRoles.map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </select>
                  <label className={styles.label}>
                    <input
                      type="checkbox"
                      checked={tempVisible}
                      onChange={(e) => setTempVisible(e.target.checked)}
                    />
                    Allow contributor profile to be publically visible?
                  </label>
                  <button
                    type="button"
                    className={styles.addTagButton}
                    onClick={() => {
                      if (!tempName || !tempRole) return
                      addContributor(tempName, tempRole, tempVisible)

                      setTempName("")
                      setTempRole(null)
                      setTempVisible(false)
                    }}
                  >
                    Submit
                  </button>
                </div>
              ) : null
            }
            tooltipInfo={TOOLTIP_TEXT.contributors}
          />

          {/* <div className={styles.fullWidthGroup}>
                  <label className={styles.label}>Source</label>
                  <input
                    type="text"
                    className={styles.input}
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                    disabled={!isEditing}
                  />
                </div>

                <div className={styles.fullWidthGroup}>
                  <label className={styles.label}>DOI</label>
                  <input
                    type="text"
                    className={styles.input}
                    value={doi}
                    onChange={(e) => setDOI(e.target.value)}
                    disabled={!isEditing}
                  />
                </div>
          */}

          <TagSelector
            label="Keywords"
            selectedTags={selectedKeywords}
            approvedTags={approvedKeywords}
            newTags={newKeywords}
            onAdd={(tagName) => addKeyword(tagName)}
            onRemove={removeKeyword}
            addButtonLabel="Add Pre-existing Keywords"
            tooltipInfo={TOOLTIP_TEXT.keywords}
            customForm={
              <div
                style={{
                  display: "flex",
                  gap: "8px",
                  marginBottom: "12px",
                  alignItems: "center",
                }}
              >
                <input
                  type="text"
                  className={styles.input}
                  placeholder="Enter keyword..."
                  value={freeKeyword}
                  onChange={(e) => setFreeKeyword(e.target.value)}
                />
                <button
                  type="button"
                  className={styles.addTagButton}
                  onClick={() => {
                    if (freeKeyword.trim()) {
                      addKeyword(freeKeyword.trim())
                      setFreeKeyword("")
                    }
                  }}
                >
                  Add Keyword
                </button>
              </div>
            }
          />

          <TagSelector
            label="Subject Headings"
            selectedTags={selectedSubjects.map((s) => s.name)}
            approvedTags={approvedSubjectNames}
            newTags={newSubjectNames}
            onAdd={(tagName) => {
              const existing = allSubjectsData?.allSubjectHeadings?.find(
                (h) => h.name === tagName
              )
              if (existing) {
                setSelectedSubjects((prev) => [
                  ...prev,
                  { id: existing.id, name: existing.name },
                ])
              }
              setNewSubjectNames((prev) => new Set(prev).add(tagName))
            }}
            onRemove={(index) => {
              setSelectedSubjects((prev) => prev.filter((_, i) => i !== index))
            }}
            addButtonLabel="Add Existing Subjects"
            customForm={
              approvedSubjectNames.length === 0 && (
                <div
                  style={{
                    color: "#666",
                    fontStyle: "italic",
                    padding: "0.5rem",
                  }}
                >
                  No subject headings found in database.
                </div>
              )
            }
            additionalForm={
              isEditing && (
                <div
                  style={{
                    display: "flex",
                    gap: "0.5rem",
                    alignItems: "center",
                    width: "100%",
                    marginTop: "0.25rem",
                  }}
                >
                  <input
                    className={styles.input}
                    type="text"
                    placeholder="Create or add new heading..."
                    value={newSubjectName}
                    onChange={(e) => setNewSubjectName(e.target.value)}
                    style={{
                      flex: 1,
                      height: "2.625rem",
                      marginBottom: 0,
                      boxSizing: "border-box",
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault()
                        handleCreateSubject()
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleCreateSubject}
                    className={styles.addTagButton}
                    style={{
                      height: "2.625rem",
                      marginTop: 0,
                      whiteSpace: "nowrap",
                      padding: "0 1.25rem",
                    }}
                  >
                    Add New Subject
                  </button>
                </div>
              )
            }
            tooltipInfo={TOOLTIP_TEXT.subjectHeadings}
          />

          <TagSelector
            label="Languages"
            selectedTags={selectedLanguages}
            approvedTags={approvedLanguages}
            newTags={newLanguages}
            onAdd={isEditing ? addLanguage : undefined}
            onRemove={isEditing ? removeLanguage : undefined}
            addButtonLabel="Add Language"
          />

          <TagSelector
            label="Spatial Coverages"
            selectedTags={selectedSpatialCoverages}
            approvedTags={approvedSpatialCoverages}
            newTags={newCoverages}
            onAdd={isEditing ? addCoverage : undefined}
            onRemove={isEditing ? removeCoverage : undefined}
            addButtonLabel="Add Spatial Coverage"
            tooltipInfo={TOOLTIP_TEXT.spatialCoverage}
          />

          <div className={styles.fieldGroup}>
            <label className={styles.label}>
              Associated People (separate by ',' if multiple)
            </label>
            <input
              type="text"
              className={styles.input}
              value={associatedPeopleInput}
              onChange={(e) => setAssociatedPeopleInput(e.target.value)}
              onBlur={(e) => {
                // Parse and set associated people when user leaves the field
                setAssociatedPeople(
                  e.target.value
                    .split(",")
                    .map((p) => p.trim())
                    .filter((p) => p.length > 0)
                    .map((name) => ({
                      id: uuidv4(),
                      name,
                    }))
                )
              }}
              disabled={!isEditing}
            />
          </div>

          {/* Might need to pull the creator(s) from creator or contributors w/ author role */}
          <div className={styles.fullWidthGroup}>
            <label className={styles.label}>Citation</label>
            <TextareaAutosize
              className={styles.input}
              value={citation}
              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
                setCitation(e.target.value)
              }
              minRows={1}
              maxRows={10}
              disabled={!isEditing}
            />
          </div>

          <div>{getDisplayName(citeFormat)}</div>
          <Dropdown
            options={Object.keys(formatMap)}
            selected={
              Object.entries(formatMap).find(
                ([_, v]) => v === citeFormat
              )?.[0] || "apa"
            }
            setSelected={(displayName) => {
              setCiteFormat(formatMap[displayName] ?? "apa")
            }}
            addButtonLabel="Change Format"
            disabled={!isEditing}
          />

          {/* Cancel and submit buttons */}
          <div className={styles.buttonGroup}>
            {isEditing ? (
              <>
                <CancelButton
                  onCancel={cancelEdits}
                  hasChanges={haveModalChanges}
                />
                <button type="submit" className={styles.submitButton}>
                  Submit
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className={styles.modalCancelButton}
              >
                Close
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  )
}

// function that compares backup state to current state + returns true/false
// pass function to CancelButton as prop
// pass to setShowCancelConfirmation in onClick

export const CancelButton = (props: {
  hasChanges: () => boolean
  onCancel: () => void
}) => {
  const [showCancelConfirmation, setShowCancelConfirmation] = useState(false)

  return (
    <div>
      <button
        type="button"
        onClick={() => {
          if (props.hasChanges()) {
            setShowCancelConfirmation(true)
          } else {
            props.onCancel()
          }
        }}
        className={styles.modalCancelButton}
      >
        Cancel
      </button>

      {showCancelConfirmation && (
        <div
          className={styles.messageOverlay}
          onClick={() => setShowCancelConfirmation(false)}
        >
          <div
            className={styles.messageBox}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.messageContent}>
              <h3 className={styles.messageTitle}>Discard Changes?</h3>
              <p className={styles.messageText}>
                You will lose all of the changes you have made for this
                document.
              </p>

              <div className={styles.messageButtonGroup}>
                {/* Just close message */}
                <a
                  className={styles.keepEditingButton}
                  onClick={() => setShowCancelConfirmation(false)}
                  aria-label="Keep Editing"
                >
                  Keep Editing
                </a>

                {/* Reset to backup state and close message */}
                <Button
                  className={styles.discardButton}
                  onClick={() => {
                    setShowCancelConfirmation(false)
                    props.onCancel()
                  }}
                  aria-label="Discard changes"
                >
                  Discard Changes
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
