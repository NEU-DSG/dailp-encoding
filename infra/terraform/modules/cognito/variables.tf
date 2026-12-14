variable "name_prefix" {
  type = string
}

variable "group_names" {
  type = set(string)
}

variable "allow_self_signup" {
  type = bool
  default = false
}
