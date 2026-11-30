#!/usr/bin/env bash
set -euo pipefail

foundation=infra/terraform/foundation
dns=infra/terraform/dns
db_jobs=infra/terraform/db-jobs
app=infra/terraform/environments/staging
staging_config_file=infra/release/staging-release-config.json
plan_bundle_name=plans.tgz

check_args() {
  if [[ "$#" -eq 1 ]]; then
    case "$1" in
      plan|apply) return 0 ;;
    esac
  fi

  echo 'Usage: staging-ci.sh {plan|apply}' >&2
  return 2
}

check_ref() {
  if [[ "$GITHUB_REF" != refs/heads/main ]]; then
    echo 'Staging releases must run from main.' >&2
    return 1
  fi
}

staging_config() {
  jq -er "$1 | strings | select(length > 0)" "$staging_config_file"
}

load_staging_config() {
  release_region="$(staging_config '.region')"
  release_state_bucket="$(staging_config '.state_bucket')"
}

check_identity() {
  local actual_account
  actual_account="$(aws_staging sts get-caller-identity --query Account --output text)" || return
  if [[ "$actual_account" != "${TF_VAR_account_id:?Set STAGING_ACCOUNT_ID}" ]]; then
    echo 'Wrong AWS account for staging.' >&2
    return 1
  fi
}

aws_staging() {
  aws --region "$release_region" --no-cli-pager "$@"
}

save_plan() {
  local root="$1" base="$2" prefix="$3"
  shift 3
  if ! terraform -chdir="$root" plan -input=false -no-color \
      -lock-timeout=2m -out="$base.tfplan" "$@" > "$base.txt" 2>&1; then
    local error_uri="$prefix/${base##*/}-error.txt"
    aws_staging s3 cp "$base.txt" "$error_uri" --sse AES256 --only-show-errors
    printf 'Terraform plan failed; see %s\n' "$error_uri" >&2
    return 1
  fi
}

resolve_db_job_images() {
  local images_json="$1"
  local bootstrap_task bootstrap_image migration_image

  # The DB jobs root registers both task definitions
  bootstrap_task="$(terraform -chdir="$db_jobs" output -json run |
    jq -er '.task_definitions["db-bootstrap"]')" || return
  bootstrap_image="$(aws_staging ecs describe-task-definition \
    --task-definition "$bootstrap_task" --output json |
    jq -er '.taskDefinition.containerDefinitions[] |
      select(.name == "db-bootstrap") | .image')" || return
  migration_image="$(jq -er '.migration_image' "$images_json")" || return

  jq -cn --arg bootstrap "$bootstrap_image" --arg migration "$migration_image" \
    '{bootstrap_image: $bootstrap, migration_image: $migration}'
}

set_plan_environment() {
  local images_json="$1"

  TF_VAR_foundation="$(terraform -chdir="$foundation" output -json foundation)"
  TF_VAR_public_dns_zone_id="$(terraform -chdir="$dns" output -raw zone_id)"
  TF_VAR_image="$(jq -er '.graphql_image' "$images_json")"
  TF_VAR_smoke_image="$(jq -er '.smoke_image' "$images_json")"
  TF_VAR_job_images="$(resolve_db_job_images "$images_json")"
  TF_VAR_staging="$(jq -cn --arg account "$TF_VAR_account_id" \
    --argjson cidrs "${STAGING_CLIENT_CIDRS:-[]}" \
    '{account_id: $account, client_cidrs: $cidrs}')"

  export TF_VAR_foundation TF_VAR_public_dns_zone_id TF_VAR_image TF_VAR_smoke_image
  export TF_VAR_job_images TF_VAR_staging
}

tar_plan_bundle() {
  local action="$1" work="$2"
  shift 2
  tar "$action" --gzip --file="$work/$plan_bundle_name" --directory="$work" "$@"
}

plan_release() {
  local work="$1" prefix="$2" digest
  local images_json="$work/images.json" bundle="$work/$plan_bundle_name"
  bash infra/release/init-staging.sh foundation dns

  bash infra/release/backend.sh > "$images_json"
  set_plan_environment "$images_json"

  save_plan "$db_jobs" "$work/db-jobs" "$prefix"
  save_plan "$app" "$work/graphql" "$prefix" -var-file=staging.tfvars

  tar_plan_bundle --create "$work" db-jobs.tfplan db-jobs.txt graphql.tfplan graphql.txt
  digest="$(sha256sum "$bundle" | awk '{print $1}')"
  aws_staging s3 cp "$bundle" "$prefix/$plan_bundle_name" --sse AES256 --only-show-errors

  printf 'sha256=%s\nattempt=%s\n' "$digest" "$GITHUB_RUN_ATTEMPT" >> "$GITHUB_OUTPUT"
  printf 'Review `db-jobs.txt` and `graphql.txt` in `%s` before approving.\n\nSHA-256: `%s`\n' \
    "$prefix/$plan_bundle_name" "$digest" >> "$GITHUB_STEP_SUMMARY"
}

apply_release() {
  local work="$1" prefix="$2" cluster app_service
  local bundle="$work/$plan_bundle_name"

  if [[ "${PLAN_ATTEMPT:-}" != "$GITHUB_RUN_ATTEMPT" ]]; then
    echo 'Select Re-run all jobs to generate and approve fresh plans.' >&2
    return 1
  fi

  aws_staging s3 cp "$prefix/$plan_bundle_name" "$bundle" --only-show-errors
  printf '%s  %s\n' "${PLAN_SHA256:?Missing plan checksum}" "$bundle" |
    sha256sum --check

  tar_plan_bundle --extract "$work"

  terraform -chdir="$db_jobs" apply -input=false -lock-timeout=2m "$work/db-jobs.tfplan"
  bash infra/release/run-db-job.sh db-migrate

  terraform -chdir="$app" apply -input=false -lock-timeout=2m "$work/graphql.tfplan"
  cluster="$(terraform -chdir="$app" output -json smoke_run | jq -er '.cluster')"
  app_service="$(terraform -chdir="$app" output -raw graphql_service_name)"
  aws_staging ecs wait services-stable --cluster "$cluster" --services "$app_service"
  bash infra/release/run-graphql-smoke.sh
}

make_s3_plans_prefix() {
  local plan_prefix
  plan_prefix="$(staging_config '.plan_prefix')" || return
  printf 's3://%s/%s/%s/%s\n' \
    "$release_state_bucket" "$plan_prefix" "$GITHUB_RUN_ID" "$GITHUB_RUN_ATTEMPT"
}

main() {
  check_args "$@"
  check_ref
  load_staging_config
  check_identity

  local phase="$1" prefix
  prefix="$(make_s3_plans_prefix)"

  release_work_dir="$(mktemp -d)"
  trap 'rm -rf -- "$release_work_dir"' EXIT

  bash infra/release/init-staging.sh db_jobs app
  case "$phase" in
    plan) plan_release "$release_work_dir" "$prefix" ;;
    apply) apply_release "$release_work_dir" "$prefix" ;;
  esac
}

main "$@"
