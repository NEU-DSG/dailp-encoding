# Root module for the prod environment.
#
# Each environment is an independent root module with its own local state
# file (terraform.tfstate). All shared infrastructure lives in
# ../modules/dailp, parameterized with this environment's values below.

module "backups_bucket" {
  source     = "../modules/backups_bucket"
  env_prefix = "dailp-prod"
}

module "dailp" {
  source = "../modules/dailp"

  # prod resources use the bare "dailp" prefix, not "dailp-prod".
  name_prefix    = "dailp"
  stage          = "prod"
  nu_environment = "production"
  app_domain     = "dailp.northeastern.edu"
  # ...but prod storage keeps the "dailp-prod" prefix.
  storage_name_prefix   = "dailp-prod"
  availability_zone     = "us-east-1c"
  app_subnet_ids        = ["subnet-0prod000000001", "subnet-0prod000000002", "subnet-0prod000000003"]
  bastion_subnet_id     = "subnet-0prod000000004"
  vpc_id                = "vpc-0prod000000001"
  aws_account_id        = "363539660090"
  db_password           = "dummy-db-password-prod"
  turnstile_site_key    = "dummy-turnstile-site-prod"
  turnstile_secret_key  = "dummy-turnstile-secret-prod"
  amplify_oauth_token   = "dummy-oauth-token-prod"
  amplify_repository    = "https://github.com/dummy/dailp-encoding.git"
  amplify_branch        = "release"
  amplify_stage         = "PRODUCTION"
  api_config_trigger    = "a2b68078caaed33886d582adca8dc37752ec7438"
  api_functions_trigger = "e2fffe7eb8bc80eeea3dcc70176638379459cd14"
  bastion_ami           = "ami-037d882b31eae26a2"
}