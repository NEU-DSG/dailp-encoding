resource "aws_lambda_function" "graphql" {
  architectures = [
    "x86_64",
  ]

  environment {
    variables = {
      "DATABASE_URL"         = "postgres://${aws_db_instance.sql_database.username}:${var.db_password}@${aws_db_instance.sql_database.endpoint}/dailp",
      "OUTBOUND_LAMBDA_NAME" = "${aws_lambda_function.outbound_turnstile.function_name}",
      "TURNSTILE_SECRET_KEY" = "${var.turnstile_secret_key}",
      "VITE_DEPLOYMENT_ENV"  = "${var.stage}"
    }
  }

  # Nix store path of the dailp-functions package; identical in every
  # environment (see flake.nix dailpFunctions).
  filename      = "/nix/store/c27m6rizga0pm58dnsfw7lkmv49f9fnq-dailp-functions/dailp-graphql.zip"
  function_name = local.graphql_function_name
  handler       = local.graphql_function_name

  lifecycle {
    create_before_destroy = true
    prevent_destroy       = false
  }

  memory_size = 512
  publish     = false
  role        = aws_iam_role.lambda_exec.arn
  runtime     = "provided.al2"

  tags = {
    "Name"              = "graphql-endpoint",
    "nu:account-code"   = "0000000",
    "nu:application"    = "dailp-app",
    "nu:creator"        = "sysna.trevino",
    "nu:department"     = "library",
    "nu:environment"    = var.nu_environment,
    "nu:function"       = "application-server",
    "nu:index"          = "256150",
    "nu:index-division" = "0000000",
    "nu:notification"   = "n.trevino@northeastern.edu",
    "nu:owner"          = "dailp",
    "nu:project"        = "dailp"
  }

  timeout = 30

  vpc_config {
    security_group_ids = [
      "${aws_security_group.mongodb_access.id}",
    ]
    subnet_ids = var.app_subnet_ids
  }
}

resource "aws_lambda_function" "outbound_turnstile" {
  architectures = [
    "x86_64",
  ]

  environment {
    variables = {
      "TURNSTILE_SECRET_KEY" = "${var.turnstile_secret_key}"
    }
  }

  filename      = "/nix/store/c27m6rizga0pm58dnsfw7lkmv49f9fnq-dailp-functions/dailp-outbound.zip"
  function_name = "${var.name_prefix}-outbound-turnstile"
  handler       = "bootstrap"

  lifecycle {
    create_before_destroy = true
    prevent_destroy       = false
  }

  memory_size = 128
  publish     = false
  role        = aws_iam_role.lambda_exec.arn
  runtime     = "provided.al2"

  tags = {
    "Name"              = "graphql-endpoint",
    "nu:account-code"   = "0000000",
    "nu:application"    = "dailp-app",
    "nu:creator"        = "sysna.trevino",
    "nu:department"     = "library",
    "nu:environment"    = var.nu_environment,
    "nu:function"       = "application-server",
    "nu:index"          = "256150",
    "nu:index-division" = "0000000",
    "nu:notification"   = "n.trevino@northeastern.edu",
    "nu:owner"          = "dailp",
    "nu:project"        = "dailp"
  }

  timeout = 30
}

resource "aws_lambda_permission" "graphql" {
  action        = "lambda:InvokeFunction"
  function_name = local.graphql_function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_api_gateway_rest_api.functions_api.execution_arn}/*/*"
  statement_id  = "AllowAPIGatewayInvoke"
}
