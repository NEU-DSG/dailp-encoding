# Root module for the dev environment.
#
# Each environment is an independent root module with its own local state
# file (terraform.tfstate). All shared infrastructure lives in
# ../modules/dailp, parameterized with this environment's values below.

module "backups_bucket" {
  source     = "../modules/backups_bucket"
  env_prefix = "dailp-dev"
}

module "dailp" {
  source = "../modules/dailp"

  name_prefix           = "dailp-dev"
  stage                 = "dev"
  nu_environment        = "development"
  app_domain            = "dev.dailp.northeastern.edu"
  storage_name_prefix   = "dailp-dev"
  availability_zone     = "us-east-1a"
  app_subnet_ids        = ["subnet-0dev00000000001", "subnet-0dev00000000002", "subnet-0dev00000000003"]
  bastion_subnet_id     = "subnet-0dev00000000004"
  vpc_id                = "vpc-0dev00000000001"
  aws_account_id        = "783177801354"
  db_password           = "dummy-db-password-dev"
  turnstile_site_key    = "dummy-turnstile-site-dev"
  turnstile_secret_key  = "dummy-turnstile-secret-dev"
  amplify_oauth_token   = "dummy-oauth-token-dev"
  amplify_repository    = "https://github.com/dummy/dailp-encoding-dev.git"
  amplify_branch        = "main"
  amplify_stage         = "DEVELOPMENT"
  api_config_trigger    = "6074ea7e348f9ec0619babb66669f9794804781c"
  api_functions_trigger = "114725c7526b430e2d6b564262029a57cfd6ff4c"
  bastion_ami           = "ami-0c2fab8ab93985c9b"
}