# Shared DAILP infrastructure, parameterized per environment.
#
# The file layout mirrors the original per-environment root modules so the
# extraction reviews as a straight copy: security.tf, database.tf,
# dynamodb.tf, s3.tf, data.tf, iam.tf, cognito.tf, lambda.tf, cloudfront.tf,
# apigateway.tf, amplify.tf.
#
# Constants that are identical in every environment stay hardcoded here:
# the Lambda package paths, the shared turnstile policy ARN, the Cognito
# user pool name, and the bastion key pair name.

locals {
  media_bucket_name     = "${var.storage_name_prefix}-media-storage"
  tf_state_bucket_name  = "${var.storage_name_prefix}-terraform-state-bucket"
  lock_table_name       = "${var.storage_name_prefix}-terraform-state-locks"
  db_name               = "${var.name_prefix}-database"
  graphql_function_name = "${var.name_prefix}-graphql"
  access_logs_bucket    = "s3-server-access-logs-${var.aws_account_id}"

  # Nix store path of the dailp-functions package (flake.nix dailpFunctions);
  # identical in every environment. Bumping it updates the lambdas AND forces
  # an API redeploy via the derived triggers in apigateway.tf.
  lambda_package_path = "/nix/store/c27m6rizga0pm58dnsfw7lkmv49f9fnq-dailp-functions"
}

module "bastion_host" {
  source = "github.com/cloudposse/terraform-aws-ec2-bastion-server?ref=v0.31.1"

  enabled       = true
  namespace     = "dailp"
  stage         = var.stage
  name          = "bastion"
  instance_type = "t4g.micro"

  # Pinned literal, not a lookup: an ami change replaces the instance and
  # wipes ~/.ssh/authorized_keys. See terraform/bastion-host.nix.
  ami      = var.bastion_ami
  key_name = "dailp-dev-2024"

  subnets = [var.bastion_subnet_id]
  vpc_id  = var.vpc_id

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
    "nu:environment"    = var.nu_environment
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
