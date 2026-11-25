variable "account_id" {
  type = string

  validation {
    condition     = can(regex("^[0-9]{12}$", var.account_id))
    error_message = "Use the 12-digit ID of the intended AWS account."
  }
}

variable "name" {
  type    = string
  default = "dailp-foundation-test"
}

variable "disposable" {
  type    = bool
  default = false
}

variable "network" {
  type = object({
    vpc_cidr             = string
    nat_az               = string
    private_subnet_slots = map(number)
  })

  validation {
    condition     = can(cidrnetmask(var.network.vpc_cidr)) && endswith(var.network.vpc_cidr, "/16")
    error_message = "Use an IPv4 /16 so plenty of options."
  }
}

variable "database" {
  type = object({
    instance_class        = string
    allocated_storage_gib = number
    multi_az              = bool
  })
}
