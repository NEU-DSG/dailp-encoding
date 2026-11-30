#!/bin/sh
set -eu

response="$(curl --fail --silent --show-error --max-time 30 \
  -H 'Content-Type: application/json' \
  --data '{"query":"{ allEditedCollections { slug } }"}' \
  "https://${API_HOSTNAME:?Set the private API hostname}/graphql")"

printf '%s\n' "$response" |
  jq -e '((.errors // []) | length == 0) and
         (.data.allEditedCollections | type == "array")' >/dev/null

echo "GraphQL database smoke test passed"
