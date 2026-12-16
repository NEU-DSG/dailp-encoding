import React from "react"
import { useHasMounted } from "src/cms/routes"
import Link from "src/components/link"
import * as Dailp from "src/graphql/dailp"
import Layout from "src/layout"
import { DailpPageContents } from "src/pages/dailp.page"
import { CollectionProvider } from "src/pages/edited-collections/edited-collection-context"
import { Page as EditedCollectionPage } from "src/pages/edited-collections/edited-collection.page"
import { PageContextProvider, usePageContext } from "src/renderer/PageShell"

// The static fallback has no route params for the requested URL.
export const Page = () => {
  const hasMounted = useHasMounted()
  const pageContext = usePageContext()
  if (!hasMounted) {
    return (
      <Layout>
        <noscript>
          <NotFound />
        </noscript>
      </Layout>
    )
  }

  const path = window.location.pathname.replace(/\/$/, "")
  const collectionSlug = /^\/collections\/([a-z0-9_-]+)$/.exec(path)?.[1]
  if (collectionSlug && collectionSlug !== "new") {
    return (
      <PageContextProvider
        pageContext={{ ...pageContext, routeParams: { collectionSlug } }}
      >
        <CollectionProvider>
          <EditedCollectionPage />
        </CollectionProvider>
      </PageContextProvider>
    )
  }

  return (
    <Layout>
      <CmsPage path={path} />
    </Layout>
  )
}

const CmsPage = ({ path }: { path: string }) => {
  const [{ data, fetching }] = Dailp.usePageByPathQuery({
    variables: {
      path: path,
    },
    requestPolicy: "network-only",
  })

  if (fetching) {
    return null
  } else if (data && data.pageByPath) {
    return <DailpPageContents path={path} />
  } else {
    return <NotFound />
  }
}

const NotFound = () => (
  <main>
    <h1>Page Not Found</h1>
    <p>
      We aren't sure what page you were looking for.{" "}
      <Link href="/">View our collection of Cherokee manuscripts</Link>
    </p>
  </main>
)
