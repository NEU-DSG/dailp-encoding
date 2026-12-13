variable "name"   { type = string }
variable "stage"                   { type = string }
variable "image"                   { type = string }

variable "desired_count"           { type = number }

variable "vpc_id" { type = string }
variable "private_subnet_ids" { type = set(string) }
variable "public_subnet_ids" {
  type = set(string)

  validation {
    condition     = length(var.public_subnet_ids) >= 2
    error_message = "An internet-facing GraphQL ALB requires at least two public subnets in different Availability Zones."
  }
}

variable "certificate_arn"    { type = string }

variable "postgres_address" { type = string }
variable "database_security_group" { type = string }
variable "database_url_secret_arn" { type = string }

variable "cognito" {
  description = "Cognito user pool and app client used by GraphQL."
  type = object({
    region       = string
    user_pool_id = string
    client_id    = string
  })
  nullable = false
}

variable "task_size" {
  type = object({
    cpu_units  = number
    memory_mib = number
  })
}
