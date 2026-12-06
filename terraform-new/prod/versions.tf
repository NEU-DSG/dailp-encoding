terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "<= 6.2"
    }
  }

  # Local state backend, matching the config-*.tf.json files in the repo root.
  backend "local" {
    path = "terraform.tfstate"
  }
}