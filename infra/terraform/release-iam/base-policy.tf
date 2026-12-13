locals {
  release_metadata_reads = [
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
        "elasticloadbalancing:DescribeRules",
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
}
