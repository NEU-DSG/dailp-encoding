import type { Meta, StoryObj } from "@storybook/react-vite"
import React from "react"
import { Provider, createClient } from "urql"
import { fromValue, never } from "wonka"
import * as Dailp from "src/graphql/dailp"
import { Timeline } from "./lexical-search"

type WordSearchResult = Dailp.WordSearchQuery["wordSearch"][number]

function mockResult(
  source: string,
  romanizedSource: string | null,
  englishGloss: string[],
  index: number,
  doc: { slug: string; title: string; collectionTitle?: string } | null
): WordSearchResult {
  return {
    __typename: "AnnotatedForm",
    source,
    normalizedSource: source,
    romanizedSource,
    englishGloss,
    index,
    position: { __typename: "PositionInDocument", index, pageNumber: "1" },
    document: doc
      ? {
          __typename: "AnnotatedDoc",
          id: doc.slug,
          slug: doc.slug,
          title: doc.title,
          isReference: false,
          collection: null,
          editedCollection: doc.collectionTitle
            ? {
                __typename: "EditedCollection",
                id: `${doc.collectionTitle}-id`,
                title: doc.collectionTitle,
                isHidden: false,
              }
            : null,
        }
      : null,
  }
}

const dollieDuncan = {
  slug: "dollie-duncan-02-11-1951",
  title: "Dollie Duncan Letter to Willie Jumper, February 11, 1951",
  collectionTitle: "Cherokees Writing the Keetoowah Way",
}
const nedCrawford = {
  slug: "ned-crawford-1929",
  title: "Ned Crawford Letter (1929)",
}

const mockResults: WordSearchResult[] = [
  mockResult("ᎧᎦᎵ", "kaga'li", ["February"], 3, dollieDuncan),
  mockResult("ᏥᎾᎩ", "jinagi", ["I just received it"], 12, nedCrawford),
  mockResult("test", "test", ["test"], 1, null),
  mockResult("ᎬᏯᎵᎮᎵᏥ", "gvyalihelichi", ["I thank you"], 7, dollieDuncan),
]

function createMockClient(wordSearch: WordSearchResult[]) {
  const client = createClient({
    url: "http://localhost/graphql",
    exchanges: [],
  })
  client.executeQuery = () =>
    fromValue({
      stale: false,
      hasNext: false,
      data: { wordSearch },
    }) as any
  client.executeMutation = (() => never) as any
  client.executeSubscription = (() => never) as any
  return client
}

const meta: Meta<typeof Timeline> = {
  title: "Components/LexicalSearch/Timeline",
  component: Timeline,
  args: {
    isReader: false,
    selectedCollections: new Set<string>(),
    showDictionaries: false,
  },
}

export default meta
type Story = StoryObj<typeof meta>

export const WithResults: Story = {
  args: { gloss: "ᎧᎦᎵ" },
  decorators: [
    (Story: React.FC) => (
      <Provider value={createMockClient(mockResults)}>
        <Story />
      </Provider>
    ),
  ],
}

export const NoResults: Story = {
  args: { gloss: "xyz" },
  decorators: [
    (Story: React.FC) => (
      <Provider value={createMockClient([])}>
        <Story />
      </Provider>
    ),
  ],
}

export const EmptyQuery: Story = {
  args: { gloss: "" },
  decorators: [
    (Story: React.FC) => (
      <Provider value={createMockClient([])}>
        <Story />
      </Provider>
    ),
  ],
}
