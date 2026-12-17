locals {
  deploy_state_keys = [for root in ["db_jobs", "app"] : local.release_config.state_keys[root]]

  deploy_graphql_cluster = "${local.plan_ecs_arn}:cluster/${local.plan_graphql_name}"
  deploy_graphql_service = "${local.plan_ecs_arn}:service/${local.plan_graphql_name}/${local.plan_graphql_name}"
  deploy_task_definitions = {
    migration = "${local.plan_ecs_arn}:task-definition/${local.plan_db_name}-db-migrate"
    graphql   = "${local.plan_ecs_arn}:task-definition/${local.plan_graphql_name}"
    smoke     = "${local.plan_ecs_arn}:task-definition/${local.plan_smoke_task_family}"
  }
  deploy_execution_roles = [
    "${local.plan_db_name}-db-migrate-exec-*",
    "${local.plan_graphql_name}-exec-*",
    "dailp-${local.release_config.environment}-smoke-exec-*",
  ]
}

resource "aws_iam_role_policy" "deploy" {
  name = "${local.release_config.environment}-release-deploy"
  role = aws_iam_role.release["deploy"].name

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = concat([
      {
        Sid      = "ListDeployStateAndWorkspacePrefixes"
        Effect   = "Allow"
        Action   = "s3:ListBucket"
        Resource = local.plan_bucket_arn
        Condition = {
          StringEquals = { "s3:prefix" = concat(local.deploy_state_keys, local.plan_lock_keys, ["env:/"]) }
        }
      },
      {
        Sid      = "ReadAndWriteDeployState"
        Effect   = "Allow"
        Action   = ["s3:GetObject", "s3:PutObject"]
        Resource = formatlist("${local.plan_bucket_arn}/%s", local.deploy_state_keys)
      },
      {
        Sid      = "ManageDeployLocks"
        Effect   = "Allow"
        Action   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
        Resource = formatlist("${local.plan_bucket_arn}/%s", local.plan_lock_keys)
      },
      {
        Sid      = "DownloadPlanBundle"
        Effect   = "Allow"
        Action   = "s3:GetObject"
        Resource = "${local.plan_bucket_arn}/${local.release_config.plan_prefix}/*/plans.tgz"
      },
      {
        Sid      = "RegisterReleaseTaskDefinitions"
        Effect   = "Allow"
        Action   = "ecs:RegisterTaskDefinition"
        Resource = flatten([for arn in values(local.deploy_task_definitions) : [arn, "${arn}:*"]])
      },
      {
        Sid       = "DeregisterOldTaskRevisions"
        Effect    = "Allow"
        Action    = "ecs:DeregisterTaskDefinition"
        Resource  = "*"
        Condition = local.regional_reads
      },
      {
        Sid      = "PassReleaseExecutionRoles"
        Effect   = "Allow"
        Action   = "iam:PassRole"
        Resource = formatlist("arn:aws:iam::${var.account_id}:role/%s", local.deploy_execution_roles)
        Condition = {
          StringEquals = { "iam:PassedToService" = "ecs-tasks.amazonaws.com" }
        }
      },
      {
        Sid      = "UpdateGraphqlService"
        Effect   = "Allow"
        Action   = "ecs:UpdateService"
        Resource = local.deploy_graphql_service
        Condition = {
          ArnEquals = { "ecs:cluster" = local.deploy_graphql_cluster }
          ArnLike   = { "ecs:task-definition" = "${local.deploy_task_definitions.graphql}:*" }
        }
      },
      {
        Sid      = "RunDatabaseMigration"
        Effect   = "Allow"
        Action   = "ecs:RunTask"
        Resource = "${local.deploy_task_definitions.migration}:*"
        Condition = {
          ArnEquals = { "ecs:cluster" = local.plan_db_run.cluster }
        }
      },
      {
        Sid      = "RunGraphqlSmokeTest"
        Effect   = "Allow"
        Action   = "ecs:RunTask"
        Resource = "${local.deploy_task_definitions.smoke}:*"
        Condition = {
          ArnEquals = { "ecs:cluster" = local.deploy_graphql_cluster }
        }
      },
      {
        Sid    = "ReadReleaseTaskStatus"
        Effect = "Allow"
        Action = "ecs:DescribeTasks"
        Resource = [
          "${local.plan_ecs_arn}:task/${local.plan_db_name}/*",
          "${local.plan_ecs_arn}:task/${local.plan_graphql_name}/*",
        ]
        Condition = {
          ArnEquals = { "ecs:cluster" = [local.plan_db_run.cluster, local.deploy_graphql_cluster] }
        }
      },
      {
        Sid    = "ReadReleaseTaskLogs"
        Effect = "Allow"
        Action = "logs:GetLogEvents"
        Resource = [
          "${local.plan_logs_arn}:log-group:/ecs/${local.plan_db_name}:log-stream:db-migrate/db-migrate/*",
          "${local.plan_logs_arn}:log-group:/ecs/${local.plan_smoke_task_family}:log-stream:smoke/graphql-smoke/*",
        ]
      },
    ], local.release_metadata_reads)
  })
}
