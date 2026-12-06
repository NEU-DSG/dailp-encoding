provider "aws" {
  region = "us-east-1"

  default_tags {
    tags = {
      "nu:account-code"   = "0000000"
      "nu:application"    = "dailp-app"
      "nu:creator"        = "sysna.trevino"
      "nu:department"     = "library"
      "nu:environment"    = "development"
      "nu:index"          = "256150"
      "nu:index-division" = "0000000"
      "nu:notification"   = "n.trevino@northeastern.edu"
      "nu:owner"          = "dailp"
      "nu:project"        = "dailp"
    }
  }
}