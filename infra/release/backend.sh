#!/usr/bin/env bash
set -euo pipefail

usage() {
  printf '%s\n' 'Usage: bash infra/release/backend.sh [--include-bootstrap]'
}

function publish_image() {

  local region="$1" ecr_uri="$2" tag_suffix="$3" target="$4"
  local repo="${ecr_uri#*/}"
  local tag="${target}-${tag_suffix}"
  local digest

  printf 'Publishing %s\n' "${ecr_uri}:${tag}" >&2
  docker buildx build --platform linux/amd64 \
    -f graphql/Dockerfile --target "$target" \
    -t "${ecr_uri}:${tag}" --push . >&2 || return 1

  digest="$(aws ecr describe-images --region "$region" \
    --repository-name "$repo" --image-ids "imageTag=${tag}" \
    --query 'imageDetails[0].imageDigest' --output text)" || return 1

  if [[ ! "$digest" =~ ^sha256:[0-9a-f]{64}$ ]]; then
    printf 'Could not resolve an image digest for %s\n' "${ecr_uri}:${tag}" >&2
    return 1
  fi
  printf '%s@%s\n' "$ecr_uri" "$digest"
}

function login_to_ecr() {
  local region="$1" ecr_uri="$2"
  local account registry

  account="$(aws sts get-caller-identity --query Account --output text)" || return
  registry="${account}.dkr.ecr.${region}.amazonaws.com"
  if [[ "$ecr_uri" != "${registry}/"?* ]]; then
    printf 'Foundation ECR repository does not match the active AWS account and region: %s\n' \
      "$ecr_uri" >&2
    return 1
  fi

  aws ecr get-login-password --region "$region" |
    docker login --username AWS --password-stdin "$registry" >&2
}

function check_args() {
  # check arguments
  if (($# > 1)); then
    usage >&2
    exit 2
  fi

  if (($# == 1)); then
    case "$1" in
      --include-bootstrap) include_bootstrap=true ;;
      -h | --help)
        usage
        exit 0
        ;;
      *)
        usage >&2
        exit 2
        ;;
    esac
  fi
}

function main() {

  local include_bootstrap=false
  local bootstrap_image=""
  local region=us-east-1

  check_args "$@"

  local script_dir="$(dirname "${BASH_SOURCE[0]}")"
  local repo_root="$(git -C "$script_dir" rev-parse --show-toplevel)"
  cd "$repo_root"


  # prepare the release
  ecr_uri="$(terraform -chdir=infra/terraform/foundation output -json foundation |
    jq -er '.ecr_repository_url | strings | select(length > 0)')"

  repo="${ecr_uri#*/}"
  tag_suffix="$(git rev-parse --short HEAD)-$(date -u +%Y%m%dT%H%M%SZ)-$$"


  login_to_ecr "$region" "$ecr_uri"

  # publish images
  migration_image="$(publish_image "$region" "$ecr_uri" "$tag_suffix" migrate)"
  graphql_image="$(publish_image "$region" "$ecr_uri" "$tag_suffix" release)"
  smoke_image="$(publish_image "$region" "$ecr_uri" "$tag_suffix" graphql-smoke)"
  if [[ "$include_bootstrap" == true ]]; then
    bootstrap_image="$(publish_image "$region" "$ecr_uri" "$tag_suffix" db-bootstrap)"
  fi

  jq -n \
    --arg graphql_image "$graphql_image" \
    --arg migration_image "$migration_image" \
    --arg smoke_image "$smoke_image" \
    --arg bootstrap_image "$bootstrap_image" \
    '{graphql_image: $graphql_image, migration_image: $migration_image, smoke_image: $smoke_image}
       + (if $bootstrap_image == "" then {} else {bootstrap_image: $bootstrap_image} end)'

}

main "$@"
