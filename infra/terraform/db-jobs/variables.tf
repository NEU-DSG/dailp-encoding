variable "account_id" {
  type = string
}

variable "name" {
  type    = string
  default = "dailp-staging-db-jb"
}

variable "foundation" {
  type = object({
    vpc_id                            = string
    private_subnet_ids                = list(string)
    postgres_address                  = string
    database_security_group           = string
    rds_admin_secret_arn              = string
    database_url_secret_arn           = string
    migration_database_url_secret_arn = string
  })
}

variable "job_images" {
  type = object({
    bootstrap_image = string
    migration_image = string
  })

  validation {
    condition = alltrue([
      for image in values(var.job_images) :
      can(regex("@sha256:[0-9a-f]{64}$", image))
    ])
    error_message = "Both job images must be pinned by digest."
  }
}
