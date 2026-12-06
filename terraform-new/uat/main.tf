# Root module for the uat environment.
#
# Add resources for this environment below. Each environment is an
# independent root module with its own local state file (terraform.tfstate).

# Root resources referenced by the modules below.

resource "aws_security_group" "mongodb_access" {
  name        = "dailp-uat-mongodb-access"
  description = "Access DAILP MongoDB servers"
  vpc_id      = "vpc-0uat00000000001"

  egress {
    from_port        = 0
    to_port          = 0
    protocol         = "-1"
    cidr_blocks      = ["0.0.0.0/0"]
    ipv6_cidr_blocks = ["::/0"]
    description      = "All egress"
  }

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_security_group" "nixos_test" {
  name        = "dailp-uat-nixos-test"
  description = "MongoDB on NixOS test"
  vpc_id      = "vpc-0uat00000000001"

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_api_gateway_rest_api" "functions_api" {
  name        = "dailp-uat-api"
  description = "DAILP API for GraphQL endpoints and REST endpoints"

  lifecycle {
    prevent_destroy = false
  }
}

resource "aws_api_gateway_resource" "graphql_read" {
  rest_api_id = aws_api_gateway_rest_api.functions_api.id
  parent_id   = aws_api_gateway_rest_api.functions_api.root_resource_id
  path_part   = "{proxy+}"
}

resource "aws_api_gateway_resource" "graphql_write" {
  rest_api_id = aws_api_gateway_rest_api.functions_api.id
  parent_id   = aws_api_gateway_rest_api.functions_api.root_resource_id
  path_part   = "graphql-edit"
}

# Modules.

module "backups_bucket" {
  source     = "../modules/backups_bucket"
  env_prefix = "dailp-uat"
}

module "bastion_host" {
  source = "github.com/cloudposse/terraform-aws-ec2-bastion-server?ref=v0.31.1"

  enabled       = true
  namespace     = "dailp"
  stage         = "uat"
  name          = "bastion"
  instance_type = "t4g.micro"

  # Pinned literal, not a lookup: an ami change replaces the instance and
  # wipes ~/.ssh/authorized_keys. See terraform/bastion-host.nix.
  ami      = "ami-03190fe20ef6b1419"
  key_name = "dailp-dev-2024"

  subnets = ["subnet-0uat00000000004"]
  vpc_id  = "vpc-0uat00000000001"

  # Don't create a new security group; reuse the ones set up for database access.
  security_groups        = [aws_security_group.mongodb_access.id, aws_security_group.nixos_test.id]
  security_group_enabled = false

  # Both false and both stated explicitly: the module defaults
  # assign_eip_address to true. The bastion is reached over SSM, not by IP.
  assign_eip_address          = false
  associate_public_ip_address = false

  disable_api_termination       = true
  root_block_device_volume_size = 30

  tags = {
    "nu:account-code"   = "0000000"
    "nu:application"    = "dailp-app"
    "nu:backups"        = "no"
    "nu:creator"        = "sysna.trevino"
    "nu:department"     = "library"
    "nu:environment"    = "staging"
    "nu:function"       = "bastion"
    "nu:index"          = "256150"
    "nu:index-division" = "0000000"
    "nu:notification"   = "n.trevino@northeastern.edu"
    "nu:os"             = "linux"
    "nu:owner"          = "dailp"
    "nu:project"        = "dailp"
  }
}

module "graphql_read_cors" {
  source  = "mewa/apigateway-cors/aws"
  version = "2.0.1"

  api                     = aws_api_gateway_rest_api.functions_api.id
  resource                = aws_api_gateway_resource.graphql_read.id
  methods                 = ["POST", "GET"]
  headers                 = ["*"]
  discard_default_headers = true
}

module "graphql_write_cors" {
  source  = "mewa/apigateway-cors/aws"
  version = "2.0.1"

  api                     = aws_api_gateway_rest_api.functions_api.id
  resource                = aws_api_gateway_resource.graphql_write.id
  methods                 = ["POST", "GET"]
  headers                 = ["*"]
  discard_default_headers = true
}

# Outputs.

output "backup_bucket_name" {
  description = "Name of the S3 bucket used for backups."
  value       = module.backups_bucket.bucket_name
}