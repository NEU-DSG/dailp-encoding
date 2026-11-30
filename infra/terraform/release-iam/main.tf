terraform {
  required_version = ">= 1.10.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  backend "s3" {
    key          = "release-iam/staging.tfstate"
    region       = "us-east-1"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region              = "us-east-1"
  allowed_account_ids = [var.account_id]
}

resource "aws_iam_openid_connect_provider" "github" {
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]

  lifecycle {
    prevent_destroy = true
  }
}

# TODO replace the repo here with the canonical NEU-DSG repo
locals {
  release_role_subjects = {
    plan   = "repo:zcstarr/dailp-encoding:ref:refs/heads/main"
    deploy = "repo:zcstarr/dailp-encoding:environment:staging"
  }
}

resource "aws_iam_role" "release" {
  for_each = local.release_role_subjects
  name     = "dailp-staging-${each.key}"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Action = "sts:AssumeRoleWithWebIdentity"
      Principal = {
        Federated = aws_iam_openid_connect_provider.github.arn
      }
      Condition = {
        StringEquals = {
          "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"
          "token.actions.githubusercontent.com:sub" = each.value
        }
      }
    }]
  })
}

# TODO update this to be able to create roles for PROD
output "plan_role_arn" {
  description = "Role ARN for the STAGING_PLAN_ROLE_ARN GitHub repository secret."
  value       = aws_iam_role.release["plan"].arn
}

output "deploy_role_arn" {
  description = "Role ARN for the STAGING_DEPLOY_ROLE_ARN staging environment secret."
  value       = aws_iam_role.release["deploy"].arn
}
