resource "aws_security_group" "smoke" {
  name_prefix = "dailp-staging-smoke-"
  description = "One-off GraphQL smoke test"
  vpc_id      = var.foundation.vpc_id
}

resource "aws_vpc_security_group_egress_rule" "smoke_https" {
  security_group_id = aws_security_group.smoke.id
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "tcp"
  from_port         = 443
  to_port           = 443
}

resource "aws_vpc_security_group_ingress_rule" "alb_from_smoke" {
  security_group_id            = module.graphql-api.alb_security_group_id
  referenced_security_group_id = aws_security_group.smoke.id
  ip_protocol                  = "tcp"
  from_port                    = 443
  to_port                      = 443
}

resource "aws_iam_role" "smoke_execution" {
  name_prefix = "dailp-${local.release_config.environment}-smoke-exec-"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = "sts:AssumeRole"
      Principal = { Service = "ecs-tasks.amazonaws.com" }
      Condition = { StringEquals = { "aws:SourceAccount" = var.staging.account_id } }
    }]
  })
}

resource "aws_iam_role_policy_attachment" "smoke_execution" {
  role       = aws_iam_role.smoke_execution.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

resource "aws_cloudwatch_log_group" "smoke" {
  name              = "/ecs/${local.release_config.graphql.smoke_task_family}"
  retention_in_days = 1
}

resource "aws_ecs_task_definition" "smoke" {
  family                   = local.release_config.graphql.smoke_task_family
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = "256"
  memory                   = "512"
  execution_role_arn       = aws_iam_role.smoke_execution.arn

  runtime_platform {
    operating_system_family = "LINUX"
    cpu_architecture        = "X86_64"
  }

  container_definitions = jsonencode([{
    name      = "graphql-smoke"
    image     = var.smoke_image
    essential = true

    environment = [
      { name = "API_HOSTNAME", value = local.release_config.graphql.api_hostname }
    ]

    logConfiguration = {
      logDriver = "awslogs"
      options = {
        "awslogs-group"         = aws_cloudwatch_log_group.smoke.name
        "awslogs-region"        = "us-east-1"
        "awslogs-stream-prefix" = "smoke"
      }
    }
  }])

  depends_on = [aws_iam_role_policy_attachment.smoke_execution]
}
