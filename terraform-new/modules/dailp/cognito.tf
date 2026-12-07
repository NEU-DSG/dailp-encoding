resource "aws_cognito_identity_pool" "main" {
  allow_unauthenticated_identities = true

  cognito_identity_providers {
    client_id               = aws_cognito_user_pool_client.main.id
    provider_name           = aws_cognito_user_pool.main.endpoint
    server_side_token_check = false
  }

  identity_pool_name = "${var.name_prefix}-user-identities"
}

resource "aws_cognito_identity_pool_roles_attachment" "main" {
  identity_pool_id = aws_cognito_identity_pool.main.id

  role_mapping {
    ambiguous_role_resolution = "AuthenticatedRole"
    identity_provider         = "${aws_cognito_user_pool.main.endpoint}:${aws_cognito_user_pool_client.main.id}"

    mapping_rule {
      claim      = "cognito:groups"
      match_type = "Equals"
      role_arn   = aws_iam_role.dailp_user_editor.arn
      value      = "Editors"
    }

    mapping_rule {
      claim      = "cognito:groups"
      match_type = "Equals"
      role_arn   = aws_iam_role.dailp_user_contributor.arn
      value      = "Contributors"
    }

    type = "Rules"
  }

  roles = {
    "authenticated"   = "${aws_iam_role.dailp_user.arn}",
    "unauthenticated" = "${aws_iam_role.dailp_user.arn}"
  }
}

resource "aws_cognito_user_group" "contributors" {
  description  = "Contributors can edit document-related info and upload audio files. Contributors cannot create new collections or add image sources."
  name         = "Contributors"
  precedence   = 2
  role_arn     = aws_iam_role.dailp_user_contributor.arn
  user_pool_id = aws_cognito_user_pool.main.id
}

resource "aws_cognito_user_group" "editors" {
  description  = "Editors can edit documents and add audio. Editors can also add edited collections."
  name         = "Editors"
  precedence   = 1
  role_arn     = aws_iam_role.dailp_user_editor.arn
  user_pool_id = aws_cognito_user_pool.main.id
}

resource "aws_cognito_user_pool" "main" {
  admin_create_user_config {
    allow_admin_create_user_only = false
  }

  auto_verified_attributes = [
    "email",
  ]
  # Same pool name in every environment.
  name = "dailp-user-pool"
  username_attributes = [
    "email",
  ]

  verification_message_template {
    email_message = "Hello, thank you for signing up for a DAILP account!\n\nYour confirmation code is {####}. Please enter this code on the confirmation page.\n\nYou can access the confirmation page at https://${var.app_domain}/auth/confirmation\n"
    email_subject = "Your DAILP account confirmation code"
  }
}

resource "aws_cognito_user_pool_client" "main" {
  allowed_oauth_flows = [
    "implicit",
  ]
  allowed_oauth_flows_user_pool_client = true
  allowed_oauth_scopes = [
    "email",
    "openid",
    "profile",
    "aws.cognito.signin.user.admin",
  ]
  callback_urls = [
    "http://localhost:8000",
    "http://localhost:9000",
  ]
  explicit_auth_flows = [
    "ALLOW_USER_SRP_AUTH",
    "ALLOW_REFRESH_TOKEN_AUTH",
  ]
  generate_secret = false
  name            = "${var.name_prefix}-user-pool-client"
  supported_identity_providers = [
    "COGNITO",
  ]
  user_pool_id = aws_cognito_user_pool.main.id
}

resource "aws_cognito_user_pool_domain" "main" {
  domain       = var.name_prefix
  user_pool_id = aws_cognito_user_pool.main.id
}
