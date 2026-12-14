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

locals {
  release_config = jsondecode(file("${path.module}/../../release/staging-release-config.json"))
}

provider "aws" {
  region              = local.release_config.region
  allowed_account_ids = [var.account_id]
}

module "cognito" {
  source = "../modules/cognito"

  name_prefix       = "dailp-${local.release_config.environment}"
  group_names       = ["Editors", "Contributors"]
  allow_self_signup = true
}
