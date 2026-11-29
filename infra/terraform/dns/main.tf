terraform {
  required_version = ">= 1.10.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  # TODO replace this with real route53 website based bucket dailp
  backend "s3" {
    key          = "dns/captainslog/terraform.tfstate"
    encrypt      = true
    use_lockfile = true
  }
}

variable "account_id" {
  type = string
}

variable "zone_name" {
  type = string
}

provider "aws" {
  region              = "us-east-1"
  allowed_account_ids = [var.account_id]
}

resource "aws_route53_zone" "public" {
  name = var.zone_name

  lifecycle {
    prevent_destroy = true
  }
}

output "zone_id" {
  value = aws_route53_zone.public.zone_id
}

output "name_servers" {
  value = aws_route53_zone.public.name_servers
}
