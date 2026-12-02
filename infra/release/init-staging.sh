#!/usr/bin/env bash
set -euo pipefail

foundation=infra/terraform/foundation
dns=infra/terraform/dns
db_jobs=infra/terraform/db-jobs
app=infra/terraform/environments/staging
staging_config_file=infra/release/staging-release-config.json

staging_config() {
  jq -er "$1 | strings | select(length > 0)" "$staging_config_file"
}

load_staging_config() {
  release_region="$(staging_config '.region')" || return
  release_state_bucket="$(staging_config '.state_bucket')" || return
  if [[ "${STATE_BUCKET:-$release_state_bucket}" != "$release_state_bucket" ]]; then
    printf 'STATE_BUCKET does not match %s.\n' "$staging_config_file" >&2
    return 1
  fi
}

staging_root_path() {
  case "$1" in
    foundation) printf '%s\n' "$foundation" ;;
    dns) printf '%s\n' "$dns" ;;
    db_jobs) printf '%s\n' "$db_jobs" ;;
    app) printf '%s\n' "$app" ;;
    release_iam) printf '%s\n' 'infra/terraform/release-iam' ;;
    cognito) printf '%s\n' 'infra/terraform/cognito' ;;
    *)
      printf 'Unknown staging Terraform root: %s\n' "$1" >&2
      return 2
      ;;
  esac
}

init_staging_root() {
  local target="$1" root key
  local key_query=".state_keys.$target"
  root="$(staging_root_path "$target")" || return
  case "$target" in
    release_iam) key_query='.release_iam_state_key' ;;
    cognito) key_query='.cognito_state_key' ;;
  esac

  key="$(staging_config "$key_query")" || return
  terraform -chdir="$root" init -input=false \
    -backend-config="bucket=$release_state_bucket" -backend-config="region=$release_region" \
    -backend-config="key=$key" -backend-config=encrypt=true -backend-config=use_lockfile=true
}


usage() {
  printf '%s\n' 'Usage: bash infra/release/init-staging.sh {foundation|dns|db_jobs|app|release_iam|cognito} ...'
}

check_args() {
  if [[ "$#" -eq 0 ]]; then
    usage >&2
    return 2
  fi
  if [[ "$#" -eq 1 && ( "$1" == -h || "$1" == --help ) ]]; then
    usage
    exit 0
  fi

  local target
  for target in "$@"; do
    if ! staging_root_path "$target" >/dev/null; then
      usage >&2
      return 2
    fi
  done
}

main() {
  check_args "$@"
  load_staging_config

  local target
  for target in "$@"; do
    init_staging_root "$target"
  done
}

main "$@"
