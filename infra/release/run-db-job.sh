#!/usr/bin/env bash
set -euo pipefail

usage() {
  printf '%s\n' 'Usage: bash infra/release/run-db-job.sh {db-migrate|db-bootstrap}'
}

check_args() {
  if [[ "$#" -eq 1 ]]; then
    case "$1" in
      db-migrate|db-bootstrap) return 0 ;;
      -h|--help)
        usage
        exit 0
        ;;
    esac
  fi

  usage >&2
  return 2
}

aws_staging() {
  aws --region us-east-1 --no-cli-pager "$@"
}

verify_account() {
  local expected_account="$1"
  local actual_account
  actual_account="$(aws_staging sts get-caller-identity --query Account --output text)" || return
  if [[ "$actual_account" != "$expected_account" ]]; then
    echo 'Wrong AWS account for staging' >&2
    return 1
  fi
}

start_task() {
  local cluster="$1" definition="$2" network="$3"
  aws_staging ecs run-task --cluster "$cluster" \
    --launch-type FARGATE --platform-version 1.4.0 \
    --task-definition "$definition" --network-configuration "$network" \
    --output json |
    jq -er 'if (.failures | length) > 0 then error(.failures | tostring)
            else .tasks[0].taskArn // error("ECS returned no task ARN") end'
}

show_task_logs() {
  local job="$1" cluster="$2" task="$3"
  aws_staging logs get-log-events \
    --log-group-name "/ecs/${cluster##*/}" \
    --log-stream-name "$job/$job/${task##*/}" \
    --query 'events[].message' --output text
}

wait_for_job() {
  local job="$1" cluster="$2" task="$3"
  local result

  printf 'Waiting for %s: %s\n' "$job" "$task"
  if ! aws_staging ecs wait tasks-stopped --cluster "$cluster" --tasks "$task"; then
    printf 'Could not confirm %s stopped. Check %s before retrying.\n' "$job" "$task" >&2
    return 1
  fi

  result="$(aws_staging ecs describe-tasks --cluster "$cluster" --tasks "$task" --output json)" || return
  jq '{failures, tasks: [.tasks[]? | {lastStatus, stoppedReason, containers: [.containers[]? | {name, exitCode, reason}]}]}' \
    <<< "$result" || return

  if ! jq -e --arg job "$job" --arg task "$task" '
    any(.tasks[]? | select(.taskArn == $task and .lastStatus == "STOPPED") | .containers[]?;
        .name == $job and .exitCode == 0)
  ' <<< "$result" >/dev/null; then
    printf '%s did not exit successfully.\n' "$job" >&2
    show_task_logs "$job" "$cluster" "$task" || true
    return 1
  fi
}

main() {
  check_args "$@" || return
  local job="$1"
  local repo_root run cluster definition network task

  verify_account "${TF_VAR_account_id:?Set the expected staging account ID}" || return

  repo_root="$(git -C "$(dirname "${BASH_SOURCE[0]}")" rev-parse --show-toplevel)" || return
  run="$(terraform -chdir="$repo_root/infra/terraform/db-jobs" output -json run)" || return
  cluster="$(jq -er '.cluster | strings | select(length > 0)' <<< "$run")" || return
  definition="$(jq -er --arg job "$job" '.task_definitions[$job] | strings | select(length > 0)' <<< "$run")" || return
  network="$(jq -ce '.network | objects' <<< "$run")" || return

  task="$(start_task "$cluster" "$definition" "$network")" || return
  wait_for_job "$job" "$cluster" "$task" || return
  printf '%s passed\n' "$job"
}

main "$@"
