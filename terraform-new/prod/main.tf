# Root module for the prod environment.
#
# Each environment is an independent root module with its own local state
# file (terraform.tfstate). All shared infrastructure lives in
# ../modules/dailp, parameterized with this environment's values: the
# env-sourced ones in variables.tf (no defaults -- supplied via TF_VAR_*
# from .env.prod) and the stage-derived ones in locals.tf.

module "backups_bucket" {
  source     = "../modules/backups_bucket"
  env_prefix = local.env_prefix
}

module "dailp" {
  source = "../modules/dailp"

  # prod resources use the bare "dailp" prefix, not "dailp-prod".
  name_prefix           = local.name_prefix
  stage                 = var.stage
  nu_environment        = local.nu_environment
  app_domain            = local.app_domain
  # ...but prod storage keeps the "dailp-prod" prefix.
  storage_name_prefix   = local.storage_name_prefix
  availability_zone     = var.availability_zone
  app_subnet_ids        = var.app_subnet_ids
  bastion_subnet_id     = var.bastion_subnet_id
  vpc_id                = var.vpc_id
  aws_account_id        = local.aws_account_id
  db_password           = var.db_password
  turnstile_site_key    = var.turnstile_site_key
  turnstile_secret_key  = var.turnstile_secret_key
  amplify_oauth_token   = var.amplify_oauth_token
  amplify_repository    = var.amplify_repository
  amplify_branch        = local.amplify_branch
  amplify_stage         = local.amplify_stage
  api_config_trigger    = local.api_config_trigger
  api_functions_trigger = local.api_functions_trigger
  bastion_ami           = local.bastion_ami
}