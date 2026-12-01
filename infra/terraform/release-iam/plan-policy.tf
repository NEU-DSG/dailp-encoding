# Read existing prerequisites as the admin; GraphQL scopes come from config, not app state.
data "terraform_remote_state" "release" {
  for_each = {
    for root in ["foundation", "dns", "db_jobs"] : root => local.release_config.state_keys[root]
  }
  backend = "s3"

  config = {
    bucket              = local.release_config.state_bucket
    key                 = each.value
    region              = local.release_config.region
    allowed_account_ids = [var.account_id]
  }
}

data "aws_route53_zone" "api_private" {
  name         = local.release_config.graphql.api_hostname
  private_zone = true
  vpc_id       = data.terraform_remote_state.release["foundation"].outputs.foundation.vpc_id
}

locals {
  plan_bucket_arn = "arn:aws:s3:::${local.release_config.state_bucket}"
  plan_state_keys = values(local.release_config.state_keys)
  plan_lock_keys  = [for root in ["db_jobs", "app"] : "${local.release_config.state_keys[root]}.tflock"]

  regional_reads = {
    StringEquals = { "aws:RequestedRegion" = local.release_config.region }
  }

  plan_db_run            = data.terraform_remote_state.release["db_jobs"].outputs.run
  plan_db_name           = basename(local.plan_db_run.cluster)
  plan_graphql_name      = local.release_config.graphql.name
  plan_smoke_task_family = local.release_config.graphql.smoke_task_family

  plan_ecr_repository = trimprefix(
    data.terraform_remote_state.release["foundation"].outputs.foundation.ecr_repository_url,
    "${var.account_id}.dkr.ecr.${local.release_config.region}.amazonaws.com/"
  )

  plan_ecs_arn  = "arn:aws:ecs:${local.release_config.region}:${var.account_id}"
  plan_logs_arn = "arn:aws:logs:${local.release_config.region}:${var.account_id}"

  plan_execution_role_patterns = concat(
    [for job in keys(local.plan_db_run.task_definitions) : "${local.plan_db_name}-${job}-exec-*"],
    [
      "${local.plan_db_name}-bootstrap-task-*",
      "${local.plan_graphql_name}-exec-*",
      "dailp-${local.release_config.environment}-smoke-exec-*",
    ]
  )

  plan_public_zone_arn  = "arn:aws:route53:::hostedzone/${data.terraform_remote_state.release["dns"].outputs.zone_id}"
  plan_private_zone_arn = data.aws_route53_zone.api_private.arn
}

resource "aws_iam_role_policy" "plan" {
  name = "${local.release_config.environment}-release-plan"
  role = aws_iam_role.release["plan"].name

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid      = "ListStateAndWorkspacePrefixes"
        Effect   = "Allow"
        Action   = "s3:ListBucket"
        Resource = local.plan_bucket_arn
        Condition = {
          StringEquals = { "s3:prefix" = concat(local.plan_state_keys, local.plan_lock_keys, ["env:/"]) }
        }
      },
      {
        Sid      = "ReadState"
        Effect   = "Allow"
        Action   = "s3:GetObject"
        Resource = formatlist("${local.plan_bucket_arn}/%s", local.plan_state_keys)
      },
      {
        Sid      = "ManagePlanLocks"
        Effect   = "Allow"
        Action   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
        Resource = formatlist("${local.plan_bucket_arn}/%s", local.plan_lock_keys)
      },
      {
        Sid      = "UploadPlanArtifacts"
        Effect   = "Allow"
        Action   = ["s3:PutObject", "s3:AbortMultipartUpload"]
        Resource = "${local.plan_bucket_arn}/${local.release_config.plan_prefix}/*"
      },
      {
        Sid       = "GetEcrLoginToken"
        Effect    = "Allow"
        Action    = "ecr:GetAuthorizationToken"
        Resource  = "*"
        Condition = local.regional_reads
      },
      {
        Sid    = "PublishReleaseImages"
        Effect = "Allow"
        Action = [
          "ecr:BatchCheckLayerAvailability",
          "ecr:BatchGetImage",
          "ecr:CompleteLayerUpload",
          "ecr:DescribeImages",
          "ecr:InitiateLayerUpload",
          "ecr:PutImage",
          "ecr:UploadLayerPart",
        ]
        Resource = "arn:aws:ecr:${local.release_config.region}:${var.account_id}:repository/${local.plan_ecr_repository}"
      },
      {
        Sid    = "ReadTaskRoles"
        Effect = "Allow"
        Action = [
          "iam:GetRole",
          "iam:GetRolePolicy",
          "iam:ListAttachedRolePolicies",
          "iam:ListRolePolicies",
        ]
        Resource = formatlist("arn:aws:iam::${var.account_id}:role/%s", local.plan_execution_role_patterns)
      },
      {
        Sid    = "ReadEcsClustersAndService"
        Effect = "Allow"
        Action = ["ecs:DescribeClusters", "ecs:DescribeServices"]
        Resource = [
          local.plan_db_run.cluster,
          "${local.plan_ecs_arn}:cluster/${local.plan_graphql_name}",
          "${local.plan_ecs_arn}:service/${local.plan_graphql_name}/${local.plan_graphql_name}",
        ]
      },
      {
        Sid    = "ReadRegionalResourceMetadata"
        Effect = "Allow"
        Action = [
          "ec2:DescribeSecurityGroups",
          "ec2:DescribeSecurityGroupRules",
          "ecs:DescribeTaskDefinition",
          "elasticloadbalancing:DescribeListenerAttributes",
          "elasticloadbalancing:DescribeListeners",
          "elasticloadbalancing:DescribeLoadBalancerAttributes",
          "elasticloadbalancing:DescribeLoadBalancers",
          "elasticloadbalancing:DescribeTags",
          "elasticloadbalancing:DescribeTargetGroupAttributes",
          "elasticloadbalancing:DescribeTargetGroups",
          "logs:DescribeLogGroups",
        ]
        Resource  = "*"
        Condition = local.regional_reads
      },
      {
        Sid    = "ReadLogGroupTags"
        Effect = "Allow"
        Action = "logs:ListTagsForResource"
        Resource = [
          "${local.plan_logs_arn}:log-group:/ecs/${local.plan_db_name}",
          "${local.plan_logs_arn}:log-group:/ecs/${local.plan_smoke_task_family}",
        ]
      },
      {
        Sid      = "ReadCertificateMetadata"
        Effect   = "Allow"
        Action   = ["acm:DescribeCertificate", "acm:ListTagsForCertificate"]
        Resource = "arn:aws:acm:${local.release_config.region}:${var.account_id}:certificate/*"
      },
      {
        Sid      = "ReadDnsRecords"
        Effect   = "Allow"
        Action   = ["route53:GetHostedZone", "route53:ListResourceRecordSets"]
        Resource = [local.plan_public_zone_arn, local.plan_private_zone_arn]
      },
      {
        Sid      = "ReadPrivateZoneTags"
        Effect   = "Allow"
        Action   = "route53:ListTagsForResource"
        Resource = local.plan_private_zone_arn
      },
    ]
  })
}
