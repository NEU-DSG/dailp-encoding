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

variable "enable_turnstile" {
  description = "Provision the Secrets Manager container for Turnstile verification. Set the secret value separately."
  type        = bool
  default     = false
}

variable "network" {
  type = object({
    vpc_cidr             = string
    nat_az               = string
    public_subnet_slots  = map(number)
    private_subnet_slots = map(number)
  })

  validation {
    condition     = can(cidrnetmask(var.network.vpc_cidr)) && endswith(var.network.vpc_cidr, "/16")
    error_message = "Use an IPv4 /16 so plenty of options."
  }

  validation {
    condition     = contains(keys(var.network.public_subnet_slots), var.network.nat_az)
    error_message = "The NAT gateway's Availability Zone must have a public subnet."
  }

  validation {
    condition = (
      length(distinct(concat(values(var.network.public_subnet_slots), values(var.network.private_subnet_slots)))) ==
      length(var.network.public_subnet_slots) + length(var.network.private_subnet_slots)
    )
    error_message = "Subnet slots must be unique across public and private subnets."
  }
}

variable "database" {
  type = object({
    instance_class        = string
    allocated_storage_gib = number
    multi_az              = bool
  })
}
