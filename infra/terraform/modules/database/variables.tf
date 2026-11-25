variable "name" {
  type = string
}

variable "vpc_id" {
  type = string
}

variable "subnet_ids" {
  type = set(string)
}

variable "database" {
  type = object({
    instance_class        = string
    allocated_storage_gib = number
    multi_az              = bool
  })
}

variable "disposable" {
  type = bool
}
