# IAM policy documents.
#
# Every policy in this stack is assembled here and handed to the resource that
# consumes it, so the trust and permission boundaries are readable in one place.

data "aws_iam_policy_document" "assume_role_policy" {
  statement {
    effect  = "Allow"
    actions = ["sts:AssumeRoleWithWebIdentity"]

    principals {
      type        = "Federated"
      identifiers = ["cognito-identity.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "cognito-identity.amazonaws.com:aud"
      values   = [aws_cognito_identity_pool.main.id]
    }
  }
}

data "aws_iam_policy_document" "trusted_assume_role_policy" {
  statement {
    effect  = "Allow"
    actions = ["sts:AssumeRoleWithWebIdentity"]

    principals {
      type        = "Federated"
      identifiers = ["cognito-identity.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "cognito-identity.amazonaws.com:aud"
      values   = [aws_cognito_identity_pool.main.id]
    }

    condition {
      test     = "ForAnyValue:StringLike"
      variable = "cognito-identity.amazonaws.com:amr"
      values   = ["authenticated"]
    }
  }
}

data "aws_iam_policy_document" "basic_user_policy" {
  statement {
    sid     = "DailpBasicUserPolicy"
    effect  = "Allow"
    actions = [
      "s3:GetObject",
      "s3:GetObjectAttributes",
      "s3:GetObjectVersion",
    ]

    resources = [
      "${aws_s3_bucket.media_storage.arn}/document-audio/*",
      "${aws_s3_bucket.media_storage.arn}/word-annotations-list/*",
      "${aws_s3_bucket.media_storage.arn}/user-uploaded-audio/*",
    ]
  }
}

# Contributor permissions are the basic-user permissions plus upload.
data "aws_iam_policy_document" "contributor_user_policy" {
  source_policy_documents = [data.aws_iam_policy_document.basic_user_policy.json]

  statement {
    sid     = "DailpContributorUserUploadPolicy"
    effect  = "Allow"
    actions = ["s3:PutObject"]

    resources = [
      "${aws_s3_bucket.media_storage.arn}/user-uploaded-audio/*",
    ]
  }
}

data "aws_iam_policy_document" "editor_user_policy" {
  statement {
    sid     = "DailpEditorUserPolicy"
    effect  = "Allow"
    actions = [
      "s3:PutObject",
      "s3:GetObject",
      "s3:DeleteObjectVersion",
      "s3:GetObjectAttributes",
      "s3:DeleteObject",
      "s3:GetObjectVersionAttributes",
      "s3:GetObjectVersion",
    ]

    resources = [
      "${aws_s3_bucket.media_storage.arn}/*",
    ]
  }
}

# Statements folded into the media bucket policy below.

data "aws_iam_policy_document" "allow_cloudfront_service_principal" {
  statement {
    sid     = "AllowCloudFrontServicePrincipal"
    effect  = "Allow"
    actions = [
      "s3:GetObject",
      "s3:PutObject",
    ]

    principals {
      type        = "Service"
      identifiers = ["cloudfront.amazonaws.com"]
    }

    resources = [
      "${aws_s3_bucket.media_storage.arn}/*",
    ]

    condition {
      test     = "StringEquals"
      variable = "AWS:SourceArn"
      values   = [aws_cloudfront_distribution.media_distribution.arn]
    }
  }
}

data "aws_iam_policy_document" "allow_dailp_user_principals" {
  statement {
    sid     = "AllowDailpUserPrincipals"
    effect  = "Allow"
    actions = [
      "s3:GetObject",
      "S3:PutObject",
    ]

    principals {
      type = "AWS"
      identifiers = [
        aws_iam_role.dailp_user.arn,
        aws_iam_role.dailp_user_editor.arn,
        aws_iam_role.dailp_user_contributor.arn,
      ]
    }

    resources = [
      "${aws_s3_bucket.media_storage.arn}/user-uploaded-audio/*",
      "${aws_s3_bucket.media_storage.arn}/user-uploaded-images/*",
    ]
  }
}

data "aws_iam_policy_document" "allow_dailp_deploy_principal" {
  statement {
    sid     = "AllowDailpDeployPrincipals"
    effect  = "Allow"
    actions = [
      "s3:GetObject",
      "s3:PutObject",
    ]

    principals {
      type        = "AWS"
      identifiers = ["arn:aws:iam::783177801354:user/dailp-deployment"]
    }

    resources = [
      "${aws_s3_bucket.media_storage.arn}/*",
    ]
  }
}

data "aws_iam_policy_document" "allow_bastion_backup_writes" {
  statement {
    sid     = "AllowBastionDbBackupWrites"
    effect  = "Allow"
    actions = [
      "s3:PutObject",
      "s3:AbortMultipartUpload",
    ]

    principals {
      type        = "AWS"
      identifiers = ["arn:aws:iam::783177801354:role/${module.bastion_host.role}"]
    }

    resources = [
      "${aws_s3_bucket.media_storage.arn}/db-backups/*",
    ]
  }
}

data "aws_iam_policy_document" "media_storage_policy_document" {
  policy_id = "PolicyForCloudFrontPrivateContent"

  source_policy_documents = [
    data.aws_iam_policy_document.allow_cloudfront_service_principal.json,
    data.aws_iam_policy_document.allow_dailp_user_principals.json,
    data.aws_iam_policy_document.allow_dailp_deploy_principal.json,
    data.aws_iam_policy_document.allow_bastion_backup_writes.json,
  ]
}