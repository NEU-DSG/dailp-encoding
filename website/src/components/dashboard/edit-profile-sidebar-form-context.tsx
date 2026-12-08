import React, { createContext, useContext, useRef, useState } from "react"
import {
  unstable_FormStateReturn as FormStateReturn,
  unstable_useFormState as useFormState,
} from "reakit"
import * as Dailp from "../../graphql/dailp"
import { useAvatarStorage } from "./utils"

/** The profile fields a user can edit, as strings ("" when unset). */
type ProfileValues = {
  displayName: string
  avatarUrl: string
  bio: string
  organization: string
  location: string
}

type ProfileFormValues = { user: ProfileValues }

function profileValuesOf(
  user: Dailp.CurrentUserQuery["currentUser"] | undefined
): ProfileValues {
  return {
    displayName: user?.displayName ?? "",
    avatarUrl: user?.avatarUrl ?? "",
    bio: user?.bio ?? "",
    organization: user?.organization ?? "",
    location: user?.location ?? "",
  }
}

const EMPTY_PROFILE = profileValuesOf(undefined)

type FormContextType = {
  form: FormStateReturn<ProfileFormValues>
  isEditing: boolean
  startEditing: () => void
  cancelEditing: () => void
  setAvatarUrl: (url: string) => void
  avatarFile: File | null
  setAvatarFile: (file: File) => void
  saveError: string | null
}

const FormContext = createContext<FormContextType>({} as FormContextType)

/** Holds the profile edit form, and saves it to the current user's profile on submit. */
export const FormProvider = (props: { children: React.ReactNode }) => {
  const [isEditing, setIsEditing] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [{ data }] = Dailp.useCurrentUserQuery()
  const [, updateUser] = Dailp.useUpdateCurrentUserMutation()
  const avatarStorage = useAvatarStorage()

  // The saved profile this edit session started from; Save sends only fields that differ.
  const savedValues = useRef<ProfileValues>(EMPTY_PROFILE)

  const finishEditing = () => {
    setAvatarFile(null)
    form.reset()
    setIsEditing(false)
  }

  const form = useFormState<ProfileFormValues>({
    values: { user: EMPTY_PROFILE },
    onSubmit: async (values) => {
      setSaveError(null)
      let profile = values.user
      if (avatarFile) {
        const url = await avatarStorage.upload(avatarFile)
        if (!url) {
          setSaveError("Couldn't upload your avatar. Please try again.")
          return
        }
        setAvatarUrl(url)
        profile = { ...profile, avatarUrl: url }
      }

      const saved = savedValues.current
      // null tells the backend to leave a field as it is.
      const ifChanged = (field: keyof ProfileValues) => {
        const value = profile[field].trim()
        return value !== saved[field] ? value : null
      }
      const update: Dailp.CurrentUserUpdate = {
        displayName: ifChanged("displayName"),
        avatarUrl: ifChanged("avatarUrl"),
        bio: ifChanged("bio"),
        organization: ifChanged("organization"),
        location: ifChanged("location"),
      }

      if (Object.values(update).some((value) => value !== null)) {
        const result = await updateUser({ user: update })
        if (result.error) {
          console.error("Profile update failed", result.error)
          setSaveError("Couldn't save your profile. Please try again.")
          return
        }
      }

      // Disabled: the media bucket's CORS rule (terraform/media-storage.nix) doesn't allow DELETE, so browsers block it.
      // // Now that the profile is saved, remove the avatar file it replaced.
      // const { username } = avatarStorage
      // const replacedKey = ownAvatarKey(saved.avatarUrl, username)
      // const keptKey = ownAvatarKey(profile.avatarUrl.trim(), username)
      // if (replacedKey && replacedKey !== keptKey) {
      //   void avatarStorage.remove([replacedKey])
      // }

      finishEditing()
    },
  })

  const startEditing = () => {
    const values = profileValuesOf(data?.currentUser)
    savedValues.current = values
    setSaveError(null)
    form.reset()
    form.update("user", values)
    setIsEditing(true)
  }

  const setAvatarUrl = (url: string) => {
    setAvatarFile(null)
    form.update(["user", "avatarUrl"], url)
  }

  return (
    <FormContext.Provider
      value={{
        form,
        isEditing,
        startEditing,
        cancelEditing: finishEditing,
        setAvatarUrl,
        avatarFile,
        setAvatarFile,
        saveError,
      }}
    >
      {props.children}
    </FormContext.Provider>
  )
}

export const useForm = () => {
  const context = useContext(FormContext)

  return context
}
