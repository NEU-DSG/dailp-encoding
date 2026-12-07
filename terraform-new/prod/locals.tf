# Values derived from var.stage, using the same rules the old nix config
# (terraform/*.nix) applied per stage. They live here rather than in the
# shared module because the naming is not uniform: prod uses the bare
# "dailp" prefix for most resources but "dailp-prod" for storage.

locals {
  name_prefix         = var.stage == "prod" ? "dailp" : "dailp-${var.stage}"
  storage_name_prefix = "dailp-${var.stage}"
  env_prefix          = "dailp-${var.stage}"

  nu_environment = {
    dev  = "development"
    uat  = "staging"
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
  bastion_ami = "ami-037d882b31eae26a2"
}