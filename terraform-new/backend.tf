terraform {
  backend "s3" {
    bucket         = "dailp-dev-terraform-state-bucket"
    key            = "terraform.tfstate"
    region         = "us-east-1"
    dynamodb_table = "dailp-dev-terraform-state-locks"
    encrypt        = true
  }
}