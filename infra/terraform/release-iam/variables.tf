variable "account_id" {
  description = "The AWS account ID that owns the staging release roles."
  type        = string

  validation {
    condition     = can(regex("^[0-9]{12}$", var.account_id))
    error_message = "Use the 12-digit ID of the intended AWS account."
  }
}

variable "private_dns_zone_id" {
  description = "The private Route 53 hosted zone ID for the staging API. Leave unset only if the zone does not exist yet."
  type        = string
  default     = null

  validation {
    condition     = var.private_dns_zone_id == null || can(regex("^Z[0-9A-Z]+$", var.private_dns_zone_id))
    error_message = "Use a Route 53 hosted zone ID without the /hostedzone/ prefix."
  }
}
