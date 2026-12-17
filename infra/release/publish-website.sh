#!/usr/bin/env bash
set -euo pipefail

if (( $# != 1 )); then
  printf 'Usage: bash %s <artifact-directory>\n' "$0" >&2
  exit 2
fi

dist="${1%/}"
if [[ -z "$dist" || ! -f "$dist/index.html" || ! -s "$dist/index.html" ]]; then
  printf 'Expected a nonempty index.html in the artifact directory: %s\n' "$1" >&2
  exit 1
fi

: "${EXPECTED_ACCOUNT_ID:?Set EXPECTED_ACCOUNT_ID to the staging AWS account ID}"
dest="s3://${WEBSITE_BUCKET:?Set WEBSITE_BUCKET to the staging website bucket}/"
account="$(aws sts get-caller-identity --query Account --output text --no-cli-pager)"
if [[ "$account" != "$EXPECTED_ACCOUNT_ID" ]]; then
  echo 'Wrong AWS account for the staging website.' >&2
  exit 1
fi

# Keep old assets available to pages that still reference them, and publish the homepage last.
aws s3 sync "$dist/" "$dest" \
  --exclude '*.html' --only-show-errors
aws s3 cp "$dist/" "$dest" --recursive \
  --exclude '*' --include '*.html' --exclude 'index.html' \
  --cache-control 'no-cache' --only-show-errors
aws s3 cp "$dist/index.html" "${dest}index.html" \
  --cache-control 'no-cache' --only-show-errors
