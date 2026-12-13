#!/usr/bin/env bash
set -euo pipefail

if (( $# != 2 )); then
  printf 'Usage: bash %s <artifact-directory> <website-url>\n' "$0" >&2
  exit 2
fi

dist="${1%/}"
base="${2%/}"
download="$(mktemp)"
trap 'rm -f -- "$download"' EXIT

verify_file() {
  local file="$1" url="$2"
  curl -fsS --max-time 30 -o "$download" -- "$url"
  if ! cmp -s "$file" "$download"; then
    printf 'Content at %s does not match %s\n' "$url" "$file" >&2
    return 1
  fi
  printf 'Verified %s\n' "$url"
}

verify_file "$dist/index.html" "$base/"
for ext in js css; do
  asset="$(find "$dist/assets" -type f -name "*.$ext" -print -quit)"
  if [[ -z "$asset" ]]; then
    printf 'No .%s file found in %s/assets\n' "$ext" "$dist" >&2
    exit 1
  fi
  verify_file "$asset" "$base/${asset#"$dist/"}"
done
