data "aws_iam_policy_document" "allow_bastion_backup_writes" {
  statement {
    actions = [
      "s3:PutObject",
      "s3:AbortMultipartUpload",
    ]

    effect = "Allow"

    principals {
      identifiers = [
        "arn:aws:iam::783177801354:role/${module.bastion_host.role}",
      ]

      type = "AWS"
    }

    resources = [
      "${aws_s3_bucket.media_storage.arn}/db-backups/*",
    ]

    sid = "AllowBastionDbBackupWrites"
  }
}

data "aws_iam_policy_document" "allow_cloudfront_service_principal" {
  statement {
    actions = [
      "s3:GetObject",
      "s3:PutObject",
    ]

    condition {
      test = "StringEquals"

      values = [
        "${aws_cloudfront_distribution.media_distribution.arn}",
      ]

      variable = "AWS:SourceArn"
    }

    effect = "Allow"

    principals {
      identifiers = [
        "cloudfront.amazonaws.com",
      ]

      type = "Service"
    }

    resources = [
      "${aws_s3_bucket.media_storage.arn}/*",
    ]

    sid = "AllowCloudFrontServicePrincipal"
  }
}

data "aws_iam_policy_document" "allow_dailp_deploy_principal" {
  statement {
    actions = [
      "s3:GetObject",
      "s3:PutObject",
    ]

    effect = "Allow"

    principals {
      identifiers = [
        "arn:aws:iam::783177801354:user/dailp-deployment",
      ]

      type = "AWS"
    }

    resources = [
      "${aws_s3_bucket.media_storage.arn}/*",
    ]

    sid = "AllowDailpDeployPrincipals"
  }
}

data "aws_iam_policy_document" "allow_dailp_user_principals" {
  statement {
    actions = [
      "s3:GetObject",
      "S3:PutObject",
    ]

    effect = "Allow"

    principals {
      identifiers = [
        "${aws_iam_role.dailp_user.arn}",
        "${aws_iam_role.dailp_user_editor.arn}",
        "${aws_iam_role.dailp_user_contributor.arn}",
      ]

      type = "AWS"
    }

    resources = [
      "${aws_s3_bucket.media_storage.arn}/user-uploaded-audio/*",
      "${aws_s3_bucket.media_storage.arn}/user-uploaded-images/*",
    ]

    sid = "AllowDailpUserPrincipals"
  }
}

data "aws_iam_policy_document" "assume_role_policy" {
  statement {
    actions = [
      "sts:AssumeRoleWithWebIdentity",
    ]

    condition {
      test = "StringEquals"

      values = [
        "${aws_cognito_identity_pool.main.id}",
      ]

      variable = "cognito-identity.amazonaws.com:aud"
    }

    effect = "Allow"

    principals {
      identifiers = [
        "cognito-identity.amazonaws.com",
      ]

      type = "Federated"
    }
  }
}

data "aws_iam_policy_document" "basic_user_policy" {
  statement {
    actions = [
      "s3:GetObject",
      "s3:GetObjectAttributes",
      "s3:GetObjectVersion",
    ]

    effect = "Allow"

    resources = [
      "${aws_s3_bucket.media_storage.arn}/document-audio/*",
      "${aws_s3_bucket.media_storage.arn}/word-annotations-list/*",
      "${aws_s3_bucket.media_storage.arn}/user-uploaded-audio/*",
    ]

    sid = "DailpBasicUserPolicy"
  }
}

data "aws_iam_policy_document" "contributor_user_policy" {
  source_policy_documents = [
    "${data.aws_iam_policy_document.basic_user_policy.json}",
  ]

  statement {
    actions = [
      "s3:PutObject",
    ]

    resources = [
      "${aws_s3_bucket.media_storage.arn}/user-uploaded-audio/*",
    ]

    sid = "DailpContributorUserUploadPolicy"
  }
}

data "aws_iam_policy_document" "editor_user_policy" {
  statement {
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

    sid = "DailpEditorUserPolicy"
  }
}

data "aws_iam_policy_document" "media_storage_policy_document" {
  policy_id = "PolicyForCloudFrontPrivateContent"

  source_policy_documents = [
    "${data.aws_iam_policy_document.allow_cloudfront_service_principal.json}",
    "${data.aws_iam_policy_document.allow_dailp_user_principals.json}",
    "${data.aws_iam_policy_document.allow_dailp_deploy_principal.json}",
    "${data.aws_iam_policy_document.allow_bastion_backup_writes.json}",
  ]
}

data "aws_iam_policy_document" "trusted_assume_role_policy" {
  statement {
    actions = [
      "sts:AssumeRoleWithWebIdentity",
    ]

    condition {
      test = "StringEquals"

      values = [
        "${aws_cognito_identity_pool.main.id}",
      ]

      variable = "cognito-identity.amazonaws.com:aud"
    }

    condition {
      test = "ForAnyValue:StringLike"

      values = [
        "authenticated",
      ]

      variable = "cognito-identity.amazonaws.com:amr"
    }

    effect = "Allow"

    principals {
      identifiers = [
        "cognito-identity.amazonaws.com",
      ]

      type = "Federated"
    }
  }
}
