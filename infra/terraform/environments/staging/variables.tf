variable "staging" {
  type = object({
    account_id                = string
    vpc_id                    = string
    private_subnet_ids        = set(string)
    client_cidrs              = set(string)
    certificate_arn           = string
    database_security_group   = string
    database_url_secret_arn   = string
  })
}

variable "staging" {
  type = object({
    account_id      = string
    client_cidrs    = set(string)
    certificate_arn = string
  })
}

variable "foundation" {
  type = object({
    vpc_id                  = string
    private_subnet_ids      = set(string)
    database_security_group = string
    database_url_secret_arn = string
  })
}

variable "image" {
  description = "GraphQL release image in ECR, pinned by digest."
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
