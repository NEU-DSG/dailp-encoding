
variable "staging" {
  type = object({
    account_id = string
  })
}

variable "foundation" {
  type = object({
    vpc_id                  = string
    private_subnet_ids      = set(string)
    public_subnet_ids       = set(string)
    postgres_address        = string
    database_security_group = string
    database_url_secret_arn = string
    turnstile_secret_arn    = optional(string)
  })
}


variable "public_dns_zone_id" {
  type        = string
  description = "Route53 zone ID for the public DNS zone."
}

variable "cognito_user_pool_id" {
  description = "ID of the Cognito user pool"
  type        = string
  nullable    = false

  validation {
    condition     = trimspace(var.cognito_user_pool_id) != ""
    error_message = "Set TF_VAR_cognito_user_pool_id to the staging Cognito user pool ID."
  }
}

variable "cognito_client_id" {
  description = "ID of the staging Cognito app client."
  type        = string
  nullable    = false

  validation {
    condition     = trimspace(var.cognito_client_id) != ""
    error_message = "Set TF_VAR_cognito_client_id to the staging Cognito app client ID."
  }
}


variable "image" {
  description = "GraphQL release image in ECR, pinned by digest."
  type        = string
}

variable "smoke_image" {
  description = "GraphQL smoke-test image in ECR, pinned by digest."
  type        = string
}

variable "desired_count" {
  description = "Number of staging Fargate tasks to run."
  type        = number
  default     = 1
}

variable "task_size" {
  type = object({
    cpu_units  = number
    memory_mib = number
  })

  default = {
    cpu_units  = 512
    memory_mib = 1024
  }
}
