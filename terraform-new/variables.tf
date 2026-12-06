variable "stage" {
  description = "Deployment stage (dev, uat, prod)."
  type        = string
}

variable "AWS_VPC_ID" {
  description = "VPC id where the bastion and database subnets live."
  type        = string
}

variable "AWS_SUBNET_PRIMARY" {
  description = "Primary subnet id (database)."
  type        = string
}

variable "AWS_SUBNET_SECONDARY0" {
  description = "Secondary subnet 0 (database)."
  type        = string
}

variable "AWS_SUBNET_SECONDARY1" {
  description = "Secondary subnet 1 (database)."
  type        = string
}

variable "AWS_SUBNET_BASTION" {
  description = "Bastion subnet id."
  type        = string
}

variable "AWS_ZONE_PRIMARY" {
  description = "Primary availability zone (database)."
  type        = string
}

variable "DATABASE_PASSWORD" {
  description = "Master password for the DAILP database."
  type        = string
  sensitive   = true
}

variable "TURNSTILE_SECRET_KEY" {
  description = "Cloudflare Turnstile secret key."
  type        = string
  sensitive   = true
}

variable "TURNSTILE_SITE_KEY" {
  description = "Cloudflare Turnstile site key."
  type        = string
  sensitive   = true
}

variable "OAUTH_TOKEN" {
  description = "Token used for OAuth-based deploys."
  type        = string
  sensitive   = true
}

variable "GIT_REPOSITORY_URL" {
  description = "Git repository used by the Amplify app."
  type        = string
}

variable "BASTION_ID" {
  description = "Existing bastion instance id used by the import block."
  type        = string
}