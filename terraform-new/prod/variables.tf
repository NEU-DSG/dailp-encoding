# Environment-sourced inputs for the prod root module.
#
# Deliberately NO defaults: terraform fails loudly when a variable is
# unset, so a missing value can never be silently deployed. Values are
# supplied via TF_VAR_<name> environment variables -- see .env.prod in the
# repo root (load with: set -a; . ./.env.prod; set +a).

variable "stage" {
  description = "Deployment stage: dev, uat, or prod."
  type        = string

  validation {
    condition     = contains(["dev", "uat", "prod"], var.stage)
    error_message = "stage must be one of: dev, uat, prod."
  }
}

variable "vpc_id" {
  description = "VPC the security groups belong to."
  type        = string
}

variable "app_subnet_ids" {
  description = "Subnets for the database subnet group and the Lambda VPC configuration."
  type        = list(string)
}

variable "bastion_subnet_id" {
  description = "Subnet for the bastion host."
  type        = string
}

variable "availability_zone" {
  description = "Availability zone for the RDS instance."
  type        = string
}

variable "db_password" {
  description = "Password for the RDS instance (also embedded in the Lambda DATABASE_URL)."
  type        = string
  sensitive   = true
}

variable "turnstile_site_key" {
  description = "Cloudflare Turnstile site key (frontend)."
  type        = string
}

variable "turnstile_secret_key" {
  description = "Cloudflare Turnstile secret key (backend)."
  type        = string
  sensitive   = true
}

variable "amplify_repository" {
  description = "GitHub repository the Amplify app builds from."
  type        = string
}

variable "amplify_oauth_token" {
  description = "GitHub OAuth token for the Amplify app."
  type        = string
  sensitive   = true
}

variable "lambda_package_path" {
  description = <<-EOT
    Nix store path of the dailp-functions lambda package. Computed by nix
    (the dailpFunctions derivation in flake.nix) and supplied via
    TF_VAR_lambda_package_path when running terraform.
  EOT
  type        = string
}