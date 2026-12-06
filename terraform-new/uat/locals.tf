# Values derived from var.stage, using the same rules the old nix config
# (terraform/*.nix) applied per stage. They live here rather than in the
# shared module because the naming is not uniform: prod uses the bare
# "dailp" prefix for most resources but "dailp-prod" for storage.

locals {
  name_prefix         = var.stage == "prod" ? "dailp" : "dailp-${var.stage}"
  storage_name_prefix = "dailp-${var.stage}"
  env_prefix          = "dailp-${var.stage}"

  nu_environment = {
    dev = "development"
    uat = "staging"
    prod = "production"
  }[var.stage]

  app_domain = var.stage == "prod" ? "dailp.northeastern.edu" : "${var.stage}.dailp.northeastern.edu"

  aws_account_id = var.stage == "dev" ? "783177801354" : "363539660090"

  amplify_branch = {
    dev  = "main"
    uat  = "uat"
    prod = "release"
  }[var.stage]

  amplify_stage = var.stage == "prod" ? "PRODUCTION" : "DEVELOPMENT"

  # Pinned bastion AMI -- an AMI change replaces the instance and wipes
  # ~/.ssh/authorized_keys, so this is deliberately a literal, not a lookup
  # (see terraform/bastion-host.nix for the full history).
  bastion_ami = "ami-03190fe20ef6b1419"

  # ---------------------------------------------------------------------
  # TODO(migration): THESE TWO HASHES ARE FROZEN LITERALS AND NOTHING
  # RECOMPUTES THEM. They were SHA1 digests computed by terranix at
  # nix-eval time (terraform/functions-base.nix) over the functions config
  # and the rendered aws_lambda_function resources, and they feed the
  # triggers map of aws_api_gateway_deployment -- the cache-buster that
  # forces the API deployment to be replaced (and the stage to re-point)
  # whenever the lambda package or its config changes. In the old pipeline
  # a rebuilt Rust lambda produced a new nix store path, which changed
  # these hashes automatically. Here they are pinned: bumping the lambda
  # package path in modules/dailp/lambda.tf updates the Lambda but will
  # NOT redeploy the API. Revisit and derive them instead (e.g. filemd5 of
  # the pinned zip, or the path string itself) rather than carrying dead
  # literals around.
  # ---------------------------------------------------------------------
  api_config_trigger    = "1000aa58b839f4cf1b7d93036bd9921407c4bd26"
  api_functions_trigger = "3ef3f4f54fffdc271eb0387c7c03393e5a4bff75"
}