import React, { useState } from "react"
import { Helmet } from "react-helmet"
import { useClient } from "urql"
import { UserRole, useUser } from "src/auth"
import { AuthGuard } from "src/components/auth-guard"
import * as Dailp from "src/graphql/dailp"
import Layout from "src/layout"
import { collectionRoute } from "src/routes"
import { uploadCollectionCoverToS3 } from "./utils"

interface NewEditedCollectionForm {
  title: string
  description: string
  thumbnail: File | null
}

const NewEditedCollectionPage = () => {
  const { user } = useUser()
  const [formData, setFormData] = useState<NewEditedCollectionForm>({
    title: "",
    description: "",
    thumbnail: null,
  })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [, addEditedCollection] = Dailp.useAddEditedCollectionMutation()
  const client = useClient()

  const handleEditedCollectionSubmit = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault()
    setIsSubmitting(true)
    setError(null)

    try {
      if (!formData.thumbnail) {
        setError("Please select a cover image to upload.")
        return
      }

      const uploadResult = await uploadCollectionCoverToS3(
        user!,
        formData.thumbnail
      )

      const result = await addEditedCollection({
        input: {
          title: formData.title,
          description: formData.description,
          thumbnailUrl: `${uploadResult.resourceUrl}`,
        },
      })

      if (result.error) {
        setError(`GraphQL Error: ${result.error.message}`)
        return
      }

      const id = result.data?.createEditedCollection
      if (!id) {
        setError("No collection ID returned from mutation.")
        return
      }

      const { data, error: lookupError } = await client
        .query<Dailp.EditedCollectionsQuery>(
          Dailp.EditedCollectionsDocument,
          {},
          { requestPolicy: "network-only" }
        )

      const collection = data?.allEditedCollections.find((item) => item.id === id)
      if (lookupError || !collection) {
        setError(
          "Collection was created, but its URL could not be loaded. Check the collection list before submitting again."
        )
        return
      }

      // Open the canonical URL directly: new collections may not have a
      // pre-rendered .pageContext.json file until the next website publish.
      window.location.assign(collectionRoute(collection.slug))
    } catch (err) {
      console.error("Exception during mutation:", err)
      setError(
        err instanceof Error ? err.message : "An unexpected error occurred"
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleTextInputChange = (
    field: "title" | "description",
    value: string
  ) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }))
  }

  return (
    <AuthGuard requiredRoles={[UserRole.Editor]}>
      <Layout>
        <Helmet title="New edited collection" />
        <main>
          <h1>Create new edited collection</h1>

          {/* Debug information */}

          {error && (
            <div
              style={{
                color: "red",
                background: "#ffe6e6",
                padding: "10px",
                border: "1px solid #ff9999",
                borderRadius: "4px",
                marginBottom: "20px",
              }}
            >
              Error: {error}
            </div>
          )}

          <form onSubmit={handleEditedCollectionSubmit}>
            <label htmlFor="title">Edited Collection Title:</label>
            <br />
            <input
              id="title"
              placeholder="Edited Collection Name"
              value={formData.title}
              onChange={(e) => handleTextInputChange("title", e.target.value)}
              required
            />
            <br />

            <div>
              <label htmlFor="description">Description:</label>
              <br />
              <textarea
                id="description"
                placeholder="Enter description"
                value={formData.description}
                onChange={(e) =>
                  handleTextInputChange("description", e.target.value)
                }
                rows={6}
                cols={50}
                required
                disabled={isSubmitting}
              />
            </div>
            <br />
            <label htmlFor="thumbnail">Collection Cover:</label>
            <br />
            <input
              id="thumbnail"
              type="file"
              accept="image/*"
              required
              onChange={(e) => {
                const file = (e.target as HTMLInputElement).files?.[0] ?? null
                setFormData((prev) => ({ ...prev, thumbnail: file }))
              }}
            />
            <br />
            <button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Creating collection..." : "Create collection"}
            </button>
          </form>
        </main>
      </Layout>
    </AuthGuard>
  )
}

export const Page = NewEditedCollectionPage
