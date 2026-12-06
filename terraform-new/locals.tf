# Naming conventions from terraform/utils.nix:
#   name = "dailp${if hide then "" else "-${stage}"}-${base}"
# In prod, some names hide the stage ("hideProd" defaults true) and others keep it.
locals {
  hide_stage = var.stage == "prod" # hideProd

  # Names that HIDE the stage in prod (hideProd names)
  api_name              = "dailp${local.hide_stage ? "" : "-${var.stage}"}-api"
  amplify_app_name      = local.hide_stage ? "dailp" : "dailp-${var.stage}"
  cognito_domain        = local.hide_stage ? "dailp" : "dailp-${var.stage}"
  cognito_client_name   = "dailp${local.hide_stage ? "" : "-${var.stage}"}-user-pool-client"
  cognito_pool          = "dailp-user-pool"
  cognito_id_pool_name  = "dailp${local.hide_stage ? "" : "-${var.stage}"}-user-identities"
  db_identifier         = "dailp${local.hide_stage ? "" : "-${var.stage}"}-database-primary"
  db_subnet_group_name  = "dailp${local.hide_stage ? "" : "-${var.stage}"}-database"
  lambda_graphql_name   = "dailp${local.hide_stage ? "" : "-${var.stage}"}-graphql"
  lambda_outbound_name  = "dailp${local.hide_stage ? "" : "-${var.stage}"}-outbound-turnstile"
  sg_mongodb_name       = "dailp${local.hide_stage ? "" : "-${var.stage}"}-mongodb-access"
  sg_nixos_name         = "dailp${local.hide_stage ? "" : "-${var.stage}"}-nixos-test"

  # Names that KEEP the stage in prod
  media_bucket_name = "dailp-${var.stage}-media-storage"
  tf_state_bucket   = "dailp-${var.stage}-terraform-state-bucket"
  tf_lock_table     = "dailp-${var.stage}-terraform-state-locks"

  env_prefix         = "dailp-${var.stage}"
  nu_environment     = { dev = "development", uat = "staging", prod = "production" }[var.stage]

  # Per-stage pinned AMI for the bastion
  bastion_ami = {
    dev  = "ami-0c2fab8ab93985c9b"
    uat  = "ami-03190fe20ef6b1419"
    prod = "ami-037d882b31eae26a2"
  }[var.stage]

  # Per-stage principals used in IAM policies
  deploy_principal_arn = var.stage == "dev" ? "arn:aws:iam::783177801354:user/dailp-deployment" : "arn:aws:iam::363539660090:user/dialp-deployment"
  bastion_backup_role_account = var.stage == "dev" ? "783177801354" : "363539660090"

  # Per-stage Amplify settings
  amplify_branch         = var.stage == "prod" ? "release" : var.stage
  amplify_branch_stage   = var.stage == "prod" ? "PRODUCTION" : "DEVELOPMENT"
  amplify_domain         = var.stage == "prod" ? "dailp.northeastern.edu" : "${var.stage}.dailp.northeastern.edu"
  amplify_repository_url = lower(var.GIT_REPOSITORY_URL)

  # Per-stage confirmation URL
  confirmation_url = var.stage == "prod" ? "https://dailp.northeastern.edu/auth/confirmation" : "https://${var.stage}.dailp.northeastern.edu/auth/confirmation"

  # Per-stage stable hashes used to trigger API Gateway re-deploys
  api_triggers = {
    dev = {
      config              = "6074ea7e348f9ec0619babb66669f9794804781c"
      functions           = "114725c7526b430e2d6b564262029a57cfd6ff4c"
      gateway_integrations = "86c4d2633119b0733a24322a54254e39d27a84cc"
    }
    uat = {
      config              = "1000aa58b839f4cf1b7d93036bd9921407c4bd26"
      functions           = "3ef3f4f54fffdc271eb0387c7c03393e5a4bff75"
      gateway_integrations = "86c4d2633119b0733a24322a54254e39d27a84cc"
    }
    prod = {
      config              = "a2b68078caaed33886d582adca8dc37752ec7438"
      functions           = "e2fffe7eb8bc80eeea3dcc70176638379459cd14"
      gateway_integrations = "86c4d2633119b0733a24322a54254e39d27a84cc"
    }
  }[var.stage]

  # CloudFront OAC name hides the stage in prod even though the media bucket keeps it
  oac_name = "dailp${local.hide_stage ? "" : "-${var.stage}"}-media-storage.s3.us-east-1.amazonaws.com"

  access_log_bucket = var.stage == "prod" ? "s3-server-access-logs-363539660090" : "s3-server-access-logs-783177801354"

  nu_tags = {
    "nu:account-code"    = "0000000"
    "nu:application"     = "dailp-app"
    "nu:creator"         = "sysna.trevino"
    "nu:department"      = "library"
    "nu:environment"     = local.nu_environment
    "nu:index"           = "256150"
    "nu:index-division"  = "0000000"
    "nu:notification"    = "n.trevino@northeastern.edu"
    "nu:owner"           = "dailp"
    "nu:project"         = "dailp"
  }
}