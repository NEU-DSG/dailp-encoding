variable "account_id" {
  description = "The AWS account ID that owns the staging release roles."
  type        = string

  validation {
    condition     = can(regex("^[0-9]{12}$", var.account_id))
    error_message = "Use the 12-digit ID of the intended AWS account."
  }
}
