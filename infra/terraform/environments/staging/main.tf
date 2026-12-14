terraform {
  required_version = ">= 1.10.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  backend "s3" {}
}


provider "aws" {
  region              = "us-east-1"
  allowed_account_ids = [var.staging.account_id]
}


locals {
  release_config = jsondecode(file("${path.module}/../../../release/staging-release-config.json"))
}

module "graphql-api" {
  source = "../../modules/graphql-api"
  name = local.release_config.graphql.name
  stage = "staging"

  image = var.image
  task_size = var.task_size
  desired_count = var.desired_count

  vpc_id             = var.foundation.vpc_id
  private_subnet_ids = var.foundation.private_subnet_ids
  public_subnet_ids  = var.foundation.public_subnet_ids

  certificate_arn = aws_acm_certificate_validation.api.certificate_arn

  postgres_address        = var.foundation.postgres_address
  database_security_group = var.foundation.database_security_group
  database_url_secret_arn = var.foundation.database_url_secret_arn

  cognito = {
    region       = local.release_config.region
    user_pool_id = var.cognito_user_pool_id
    client_id    = var.cognito_client_id
  }

  turnstile = var.foundation.turnstile_secret_arn == null ? null : {
    secret_arn        = var.foundation.turnstile_secret_arn
    expected_hostname = "staging.captainslog.website"
  }
}


resource "aws_vpc_security_group_ingress_rule" "postgres_from_graphql" {
  security_group_id            = var.foundation.database_security_group
  referenced_security_group_id = module.graphql-api.task_security_group_id
  ip_protocol                  = "tcp"
  from_port                    = 5432
  to_port                      = 5432
}

output "task_security_group_id" {
  value = module.graphql-api.task_security_group_id
}
