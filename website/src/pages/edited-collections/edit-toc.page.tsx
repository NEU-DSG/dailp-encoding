import React from "react"
import { UserRole } from "src/auth"
import { Link } from "src/components"
import { AuthGuard } from "src/components/auth-guard/auth-guard"
import * as Dailp from "src/graphql/dailp"
import Layout from "src/layout"
import { EditableToc } from "src/pages/edited-collections/edit-toc/edit-toc"
import { useLocation, useRouteParams } from "src/renderer/PageShell"

const EditTocPage = () => {
  const location = useLocation()
  const collectionSlug = location.search["collectionSlug"]

  const [{ data, fetching }, refetch] = Dailp.useEditedCollectionQuery({
    variables: { slug: collectionSlug! },
  })

  if (!collectionSlug) {
    return <div>Collection slug not found</div>
  }
  return (
    <AuthGuard requiredRoles={[UserRole.Editor, UserRole.Admin]}>
      <Layout>
        <main>
          {data == undefined || data.editedCollection == null ? (
            <div>
              No collection data for slug{" "}
              <span style={{ fontWeight: "bold" }}>{collectionSlug}</span> found
              <br />
              <Link href={`/collections/new`}>Create a new collection</Link>
              <br />
              <Link href={`/`}>Back to home</Link>
            </div>
          ) : (
            <>
              <h1 style={{ marginBottom: 16 }}>Edit Table of Contents</h1>
              <Link href={`/collections/${collectionSlug}`}>
                Back to collection
              </Link>
              <br />
              <EditableToc collectionSlug={collectionSlug} />
            </>
          )}
        </main>
      </Layout>
    </AuthGuard>
  )
}

export const Page = EditTocPage
