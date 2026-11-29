terraform {
  required_version = ">= 1.10.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  backend "s3" {
    region       = "us-east-1"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region              = "us-east-1"
  allowed_account_ids = [var.account_id]
}

locals {
  jobs = {
    db-bootstrap = var.job_images.bootstrap_image
    db-migrate   = var.job_images.migration_image
  }

  ecs_trust = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = "sts:AssumeRole"
      Principal = { Service = "ecs-tasks.amazonaws.com" }
      Condition = { StringEquals = { "aws:SourceAccount" = var.account_id } }
    }]
  })
}

resource "aws_ecs_cluster" "jobs" {
  name = var.name
}

resource "aws_cloudwatch_log_group" "jobs" {
  name              = "/ecs/${var.name}"
  retention_in_days = 14
}

resource "aws_security_group" "jobs" {
  name_prefix = "${var.name}-"
  description = "Database jobs; no inbound access"
  vpc_id      = var.foundation.vpc_id
}

resource "aws_vpc_security_group_egress_rule" "https" {
  security_group_id = aws_security_group.jobs.id
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "tcp"
  from_port         = 443
  to_port           = 443
}

resource "aws_vpc_security_group_egress_rule" "postgres" {
  security_group_id            = aws_security_group.jobs.id
  referenced_security_group_id = var.foundation.database_security_group
  ip_protocol                  = "tcp"
  from_port                    = 5432
  to_port                      = 5432
}


resource "aws_vpc_security_group_ingress_rule" "postgres_from_jobs" {
  security_group_id            = var.foundation.database_security_group
  referenced_security_group_id = aws_security_group.jobs.id
  ip_protocol                  = "tcp"
  from_port                    = 5432
  to_port                      = 5432
}

resource "aws_iam_role" "execution" {
  for_each           = local.jobs
  name_prefix        = "${var.name}-${each.key}-exec-"
  assume_role_policy = local.ecs_trust
}

resource "aws_iam_role_policy_attachment" "execution" {
  for_each   = aws_iam_role.execution
  role       = each.value.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

resource "aws_iam_role_policy" "migrator_secret" {
  name = "read-migrator-secret"
  role = aws_iam_role.execution["db-migrate"].name

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = "secretsmanager:GetSecretValue"
      Resource = var.foundation.migration_database_url_secret_arn
    }]
  })
}

resource "aws_iam_role" "bootstrap" {
  name_prefix        = "${var.name}-bootstrap-task-"
  assume_role_policy = local.ecs_trust
}

resource "aws_iam_role_policy" "bootstrap_secrets" {
  name = "initialize-database-logins"
  role = aws_iam_role.bootstrap.name

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = "secretsmanager:GetSecretValue"
        Resource = var.foundation.rds_admin_secret_arn
      },
      {
        Effect = "Allow"
        Action = ["secretsmanager:GetSecretValue", "secretsmanager:PutSecretValue"]
        Resource = [
          var.foundation.migration_database_url_secret_arn,
          var.foundation.database_url_secret_arn,
        ]
      },
    ]
  })
}

resource "aws_ecs_task_definition" "job" {
  for_each                 = local.jobs
  family                   = "${var.name}-${each.key}"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = "512"
  memory                   = "1024"
  execution_role_arn       = aws_iam_role.execution[each.key].arn
  task_role_arn            = each.key == "db-bootstrap" ? aws_iam_role.bootstrap.arn : null

  runtime_platform {
    operating_system_family = "LINUX"
    cpu_architecture        = "X86_64"
  }

  container_definitions = jsonencode([{
    name      = each.key
    image     = each.value
    essential = true

    // TODO database_url_secret_arn to rename to app_password_secret_arn
    // migration_password_secret_arn since moving from passing db_urls around
    environment = each.key == "db-bootstrap" ? [
      { name = "PGHOST", value = var.foundation.postgres_address },
      { name = "RDS_ADMIN_SECRET_ARN", value = var.foundation.rds_admin_secret_arn },
      { name = "MIGRATION_SECRET_ARN", value = var.foundation.migration_database_url_secret_arn },
      { name = "APP_SECRET_ARN", value = var.foundation.database_url_secret_arn },
    ] : [
      { name = "PGHOST", value = var.foundation.postgres_address },
    ]

    secrets = each.key == "db-migrate" ? [{
      name      = "PGPASSWORD"
      valueFrom = "${var.foundation.migration_database_url_secret_arn}:password::"
    }] : []

    logConfiguration = {
      logDriver = "awslogs"
      options = {
        "awslogs-group"         = aws_cloudwatch_log_group.jobs.name
        "awslogs-region"        = "us-east-1"
        "awslogs-stream-prefix" = each.key
      }
    }
  }])

  depends_on = [
    aws_iam_role_policy_attachment.execution,
    aws_iam_role_policy.migrator_secret,
    aws_iam_role_policy.bootstrap_secrets,
  ]
}
