resource "aws_s3_bucket" "media_storage" {
  bucket = "dailp-prod-media-storage"

  lifecycle {
    prevent_destroy = true
  }
}

resource "aws_s3_bucket" "tf_state_bucket" {
  bucket = "dailp-prod-terraform-state-bucket"

  lifecycle {
    prevent_destroy = true
  }

  tags = {
    "Name"              = "Terraform state storage",
    "Terraform"         = "true",
    "nu:account-code"   = "0000000",
    "nu:application"    = "dailp-app",
    "nu:creator"        = "sysna.trevino",
    "nu:department"     = "library",
    "nu:environment"    = "production",
    "nu:index"          = "256150",
    "nu:index-division" = "0000000",
    "nu:notification"   = "n.trevino@northeastern.edu",
    "nu:owner"          = "dailp",
    "nu:project"        = "dailp"
  }
}

resource "aws_s3_bucket_acl" "media_storage" {
  acl    = "private"
  bucket = aws_s3_bucket.media_storage.id
}

resource "aws_s3_bucket_acl" "tf_state_bucket" {
  acl    = "private"
  bucket = aws_s3_bucket.tf_state_bucket.id
}

resource "aws_s3_bucket_cors_configuration" "media_storage_cors" {
  bucket = aws_s3_bucket.media_storage.id

  cors_rule {
    allowed_headers = [
      "*",
    ]
    allowed_methods = [
      "GET",
      "PUT",
      "POST",
    ]
    allowed_origins = [
      "*",
    ]
    max_age_seconds = 3600
  }
}

resource "aws_s3_bucket_logging" "media_storage_logging" {
  bucket        = aws_s3_bucket.media_storage.id
  target_bucket = "s3-server-access-logs-363539660090"
  target_prefix = "/dailp-prod-media-storage"
}

resource "aws_s3_bucket_logging" "tf_state_bucket" {
  bucket        = aws_s3_bucket.tf_state_bucket.id
  target_bucket = "s3-server-access-logs-363539660090"
  target_prefix = "/dailp-prod-terraform-state-bucket"
}

resource "aws_s3_bucket_policy" "media_storage_policy" {
  bucket = aws_s3_bucket.media_storage.id
  policy = data.aws_iam_policy_document.media_storage_policy_document.json
}

resource "aws_s3_bucket_server_side_encryption_configuration" "media_storage_encryption" {
  bucket = aws_s3_bucket.media_storage.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "tf_state_bucket" {
  bucket = aws_s3_bucket.tf_state_bucket.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_versioning" "media_storage_versioning" {
  bucket = aws_s3_bucket.media_storage.id

  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_versioning" "tf_state_bucket" {
  bucket = aws_s3_bucket.tf_state_bucket.id

  versioning_configuration {
    status = "Enabled"
  }
}
