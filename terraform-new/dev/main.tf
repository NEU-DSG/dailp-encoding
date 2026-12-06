# Root module for the dev environment.
#
# Add resources for this environment below. Each environment is an
# independent root module with its own local state file (terraform.tfstate).

module "backups_bucket" {
  source     = "../modules/backups_bucket"
  env_prefix = "dailp-dev"
}

output "backup_bucket_name" {
  description = "Name of the S3 bucket used for backups."
  value       = module.backups_bucket.bucket_name
}