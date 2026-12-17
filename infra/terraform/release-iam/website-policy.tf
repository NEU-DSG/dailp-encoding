data "terraform_remote_state" "website" {
  backend = "s3"

  config = {
    bucket              = local.release_config.state_bucket
    key                 = local.release_config.state_keys.website
    region              = local.release_config.region
    allowed_account_ids = [var.account_id]
  }
}

locals {
  website_bucket = data.terraform_remote_state.website.outputs.bucket_name
}

resource "aws_iam_role_policy" "website_publish" {
  name = "staging-website-publish"
  role = aws_iam_role.release["website"].name

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = "s3:ListBucket"
        Resource = "arn:aws:s3:::${local.website_bucket}"
      },
      {
        Effect   = "Allow"
        Action   = "s3:PutObject"
        Resource = "arn:aws:s3:::${local.website_bucket}/*"
      }
    ]
  })
}

output "website_publish_role_arn" {
  value = aws_iam_role.release["website"].arn
}

output "website_publish_bucket" {
  value = local.website_bucket
}
