resource "aws_iam_policy" "dailp_basic_user_policy" {
  description = "Allows minimal S3 read permissions for unauthenticated users."
  name        = "${var.name_prefix}-basic-user-policy"
  policy      = data.aws_iam_policy_document.basic_user_policy.json
}

resource "aws_iam_policy" "dailp_editor_policy" {
  description = "A policy giving editors permission to read and write to DAILPs S3 media bucket"
  name        = "${var.name_prefix}-editor-policy"
  policy      = data.aws_iam_policy_document.editor_user_policy.json
}

resource "aws_iam_policy" "dailp_user_contributor_policy" {
  description = "Permissions for DAILP users at the Contributor level."
  name        = "${var.name_prefix}-user-contributor-policy"
  policy      = data.aws_iam_policy_document.contributor_user_policy.json
}

resource "aws_iam_role" "amplify_role" {
  assume_role_policy = "{\"Statement\":[{\"Action\":\"sts:AssumeRole\",\"Effect\":\"Allow\",\"Principal\":{\"Service\":\"amplify.amazonaws.com\"}}],\"Version\":\"2008-10-17\"}"
  name               = "${var.name_prefix}-amplify-role"
}

resource "aws_iam_role" "dailp_user" {
  assume_role_policy = data.aws_iam_policy_document.assume_role_policy.json
  description        = "A basic unauthenticated DAILP user"
  name               = "${var.name_prefix}-user"
}

resource "aws_iam_role" "dailp_user_contributor" {
  assume_role_policy = data.aws_iam_policy_document.trusted_assume_role_policy.json
  description        = "A DAILP user with basic read/update permissions."
  name               = "${var.name_prefix}-user-contributor"
}

resource "aws_iam_role" "dailp_user_editor" {
  assume_role_policy = data.aws_iam_policy_document.trusted_assume_role_policy.json
  description        = "A user with editorial permissions on DAILP"
  name               = "${var.name_prefix}-user-editor"
}

resource "aws_iam_role" "lambda_exec" {
  assume_role_policy = "{\n  \"Version\": \"2012-10-17\",\n  \"Statement\": [\n    {\n      \"Action\": \"sts:AssumeRole\",\n      \"Principal\": {\n        \"Service\": \"lambda.amazonaws.com\"\n      },\n      \"Effect\": \"Allow\",\n      \"Sid\": \"\"\n    }\n  ]\n}\n"

  lifecycle {
    prevent_destroy = false
  }

  name = "${var.name_prefix}-lambda-execution"
}

resource "aws_iam_role_policy" "amplify_role_policy" {
  name   = "Amplify"
  policy = "{\"Statement\":[{\"Action\":\"amplify:*\",\"Effect\":\"Allow\",\"Resource\":\"*\"}]}"
  role   = aws_iam_role.amplify_role.id
}

resource "aws_iam_role_policy_attachment" "basic_user" {
  policy_arn = aws_iam_policy.dailp_basic_user_policy.arn
  role       = aws_iam_role.dailp_user.name
}

resource "aws_iam_role_policy_attachment" "contributor" {
  policy_arn = aws_iam_policy.dailp_user_contributor_policy.arn
  role       = aws_iam_role.dailp_user_contributor.name
}

resource "aws_iam_role_policy_attachment" "editor" {
  policy_arn = aws_iam_policy.dailp_editor_policy.arn
  role       = aws_iam_role.dailp_user_editor.name
}

resource "aws_iam_role_policy_attachments_exclusive" "lambda_exec_policies" {
  # The turnstile policy lives in a shared account, not the deploying one,
  # and is identical in every environment.
  policy_arns = [
    "arn:aws:iam::aws:policy/service-role/AWSLambdaVPCAccessExecutionRole",
    "arn:aws:iam::783177801354:policy/invoke-outbound-turnstile",
  ]
  role_name = aws_iam_role.lambda_exec.name
}
