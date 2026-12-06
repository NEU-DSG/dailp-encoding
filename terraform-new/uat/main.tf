# Root module for the uat environment.
#
# Each environment is an independent root module with its own local state
# file (terraform.tfstate). All shared infrastructure lives in
# ../modules/dailp, parameterized with this environment's values below.

module "backups_bucket" {
  source     = "../modules/backups_bucket"
  env_prefix = "dailp-uat"
}

module "dailp" {
  source = "../modules/dailp"

  name_prefix           = "dailp-uat"
  stage                 = "uat"
  nu_environment        = "staging"
  app_domain            = "uat.dailp.northeastern.edu"
  storage_name_prefix   = "dailp-uat"
  availability_zone     = "us-east-1b"
  app_subnet_ids        = ["subnet-0uat00000000001", "subnet-0uat00000000002", "subnet-0uat00000000003"]
  bastion_subnet_id     = "subnet-0uat00000000004"
  vpc_id                = "vpc-0uat00000000001"
  aws_account_id        = "363539660090"
  db_password           = "dummy-db-password-uat"
  turnstile_site_key    = "dummy-turnstile-site-uat"
  turnstile_secret_key  = "dummy-turnstile-secret-uat"
  amplify_oauth_token   = "dummy-oauth-token-uat"
  amplify_repository    = "https://github.com/dummy/dailp-encoding-uat.git"
  amplify_branch        = "uat"
  amplify_stage         = "DEVELOPMENT"
  api_config_trigger    = "1000aa58b839f4cf1b7d93036bd9921407c4bd26"
  api_functions_trigger = "3ef3f4f54fffdc271eb0387c7c03393e5a4bff75"
  bastion_ami           = "ami-03190fe20ef6b1419"
}