variable "name"   { type = string }
variable "stage"                   { type = string }
variable "image"                   { type = string }

variable "desired_count"           { type = number }

variable "vpc_id" { type = string }
variable "private_subnet_ids" { type = set(string) }
variable "client_cidrs"       { type = set(string) }

variable "certificate_arn"    { type = string }

variable "postgres_address" { type = string }
variable "database_security_group" { type = string }
variable "database_url_secret_arn" { type = string }

variable "task_size" {
  type = object({
    cpu_units  = number
    memory_mib = number
  })
}
