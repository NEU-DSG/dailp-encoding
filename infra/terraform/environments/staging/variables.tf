
variable "staging" {
  type = object({
    account_id      = string
    client_cidrs    = set(string)
  })
}

variable "foundation" {
  type = object({
    vpc_id                  = string
    private_subnet_ids      = set(string)
    postgres_address        = string
    database_security_group = string
    database_url_secret_arn = string
  })
}

variable "api_hostname" {
  type        = string
  description = "Hostname for the API service."
}

variable "public_dns_zone_id" {
  type        = string
  description = "Route53 zone ID for the public DNS zone."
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
