resource "aws_dynamodb_table" "tf_lock_state" {
  attribute {
    name = "LockID"
    type = "S"
  }

  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "LockID"

  lifecycle {
    prevent_destroy = true
  }

  name = "dailp-dev-terraform-state-locks"

  tags = {
    "BuiltBy"           = "Terraform",
    "Name"              = "dailp-dev-terraform-state-locks",
    "nu:account-code"   = "0000000",
    "nu:application"    = "dailp-app",
    "nu:creator"        = "sysna.trevino",
    "nu:department"     = "library",
    "nu:environment"    = "development",
    "nu:index"          = "256150",
    "nu:index-division" = "0000000",
    "nu:notification"   = "n.trevino@northeastern.edu",
    "nu:owner"          = "dailp",
    "nu:project"        = "dailp"
  }
}
