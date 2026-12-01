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
  region              = local.release_config.region
  allowed_account_ids = [var.account_id]
}

resource "aws_iam_openid_connect_provider" "github" {
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]

  lifecycle {
    prevent_destroy = true
  }
}

locals {
  release_config = jsondecode(file("${path.module}/../../release/staging-release-config.json"))

  # TODO switch github_repository in the release config to the canonical NEU-DSG repo.
  release_role_subjects = {
    plan   = "repo:${local.release_config.github_repository}:ref:refs/heads/main"
    deploy = "repo:${local.release_config.github_repository}:environment:${local.release_config.environment}"
  }
}

resource "aws_iam_role" "release" {
  for_each = local.release_role_subjects
  name     = "dailp-${local.release_config.environment}-${each.key}"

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
