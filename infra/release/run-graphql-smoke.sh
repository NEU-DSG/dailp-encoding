#!/usr/bin/env bash
set -euo pipefail

repo_root="$(git -C "$(dirname "${BASH_SOURCE[0]}")" rev-parse --show-toplevel)"
staging_dir="$repo_root/infra/terraform/environments/staging"

aws_staging() {
  aws --region us-east-1 --no-cli-pager "$@"
}

expected_account="${TF_VAR_account_id:?Set the expected staging account ID}"
actual_account="$(aws_staging sts get-caller-identity --query Account --output text)"
if [[ "$actual_account" != "$expected_account" ]]; then
  echo "Wrong AWS account for staging" >&2
  exit 1
fi

run="$(terraform -chdir="$staging_dir" output -json smoke_run)"
cluster="$(jq -er '.cluster' <<< "$run")"
definition="$(jq -er '.task_definition' <<< "$run")"
network="$(jq -ce '.network' <<< "$run")"

task="$(aws_staging ecs run-task --cluster "$cluster" \
  --launch-type FARGATE --platform-version 1.4.0 \
  --task-definition "$definition" --network-configuration "$network" \
  --output json |
  jq -er 'if (.failures | length) > 0 then error(.failures | tostring)
          else .tasks[0].taskArn // error("ECS returned no task ARN") end')"

printf 'Waiting for smoke task: %s\n' "$task"
aws_staging ecs wait tasks-stopped --cluster "$cluster" --tasks "$task"

result="$(aws_staging ecs describe-tasks --cluster "$cluster" \
  --tasks "$task" --output json)"
jq '.tasks[0] | {stoppedReason, containers: [.containers[] | {name, exitCode, reason}]}' \
  <<< "$result"

if ! jq -e 'any(.tasks[0].containers[]?; .name == "graphql-smoke" and .exitCode == 0)' \
    <<< "$result" >/dev/null; then
  if smoke_task_family="$(jq -er '.graphql.smoke_task_family' "$repo_root/infra/release/staging-release-config.json")"; then
    aws_staging logs get-log-events \
      --log-group-name "/ecs/$smoke_task_family" \
      --log-stream-name "smoke/graphql-smoke/${task##*/}" \
      --query 'events[].message' --output text || true
  fi
  exit 1
fi

echo "GraphQL smoke test passed"
