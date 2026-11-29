terraform {
  required_version = ">= 1.10.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  backend "s3" {
    key          = "ecs/staging/terraform.tfstate"
    encrypt      = true
    use_lockfile = true
  }
}


provider "aws" {
  region              = "us-east-1"
  allowed_account_ids = [var.staging.account_id]
}


module "graphql-api" {
  source = "../../modules/graphql-api"
  name = "dailp-graphql-staging"
  stage = "staging"

  image = var.image
  task_size = var.task_size
  desired_count = var.desired_count

  vpc_id = var.foundation.vpc_id
  private_subnet_ids = var.foundation.private_subnet_ids
  client_cidrs = var.staging.client_cidrs

  certificate_arn = var.staging.certificate_arn

  postgres_address        = var.foundation.postgres_address
  database_security_group = var.foundation.database_security_group
  database_url_secret_arn = var.foundation.database_url_secret_arn
}

output "task_security_group_id" {
  value = module.graphql-api.task_security_group_id
}
