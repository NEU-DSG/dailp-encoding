# Per-environment values for the shared DAILP infrastructure.
#
# Each environment root module (dev/, uat/, prod/) calls this module once
# with its own values; the resource code itself is identical everywhere.

variable "name_prefix" {
  description = <<-EOT
    Prefix for every resource name. Stated explicitly rather than derived
    from `stage`: prod uses the bare "dailp" prefix, not "dailp-prod".
  EOT
  type        = string
}

variable "stage" {
  description = "Deployment stage: dev, uat, or prod."
  type        = string

  validation {
    condition     = contains(["dev", "uat", "prod"], var.stage)
    error_message = "stage must be one of: dev, uat, prod."
  }
}

variable "nu_environment" {
  description = "Value of the nu:environment tag for this environment."
  type        = string

  validation {
    condition     = contains(["development", "staging", "production"], var.nu_environment)
    error_message = "nu_environment must be one of: development, staging, production."
  }
}

variable "app_domain" {
  description = "Public domain of the deployment; also builds the Cognito confirmation-page URL."
  type        = string
}

variable "storage_name_prefix" {
  description = <<-EOT
    Prefix for the S3 buckets and the DynamoDB lock table. Explicit rather
    than derived from `name_prefix` because the naming is not uniform
    today: prod names its storage "dailp-prod-*" while its other
    resources use the bare "dailp" prefix. Kept as-is until the naming
    inconsistency is deliberately resolved.
  EOT
  type        = string
}

variable "availability_zone" {
  description = "Availability zone for the RDS instance."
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

variable "vpc_id" {
  description = "VPC the security groups belong to."
  type        = string
}

variable "aws_account_id" {
  description = <<-EOT
    AWS account this environment deploys into. Used for the bastion-role
    and deployment-user principal ARNs and the S3 access-log bucket name.
  EOT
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

variable "amplify_oauth_token" {
  description = "GitHub OAuth token for the Amplify app."
  type        = string
  sensitive   = true
}

variable "amplify_repository" {
  description = "GitHub repository the Amplify app builds from."
  type        = string
}

variable "amplify_branch" {
  description = "Amplify branch that tracks this environment (main, uat, or release)."
  type        = string
}

variable "amplify_stage" {
  description = "Amplify branch stage: DEVELOPMENT or PRODUCTION."
  type        = string

  validation {
    condition     = contains(["DEVELOPMENT", "PRODUCTION"], var.amplify_stage)
    error_message = "amplify_stage must be one of: DEVELOPMENT, PRODUCTION."
  }
}

variable "bastion_ami" {
  description = <<-EOT
    Pinned bastion AMI. Not a lookup: an AMI change replaces the instance
    and wipes ~/.ssh/authorized_keys.
  EOT
  type        = string
}

variable "lambda_package_path" {
  description = <<-EOT
    Nix store path of the dailp-functions lambda package (the dailpFunctions
    derivation in flake.nix). Supplied by the root module so the path is
    computed by nix rather than hardcoded here.
  EOT
  type        = string
}
