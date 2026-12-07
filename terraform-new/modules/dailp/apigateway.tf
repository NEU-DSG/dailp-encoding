resource "aws_api_gateway_authorizer" "functions_api" {
  name = "DailpUserPoolAuthorizer"
  provider_arns = [
    "${aws_cognito_user_pool.main.arn}",
  ]
  rest_api_id = aws_api_gateway_rest_api.functions_api.id
  type        = "COGNITO_USER_POOLS"
}

resource "aws_api_gateway_deployment" "functions_api" {
  depends_on = [
    module.graphql_read_cors,
    aws_api_gateway_integration.graphql_read,
    module.graphql_write_cors,
    aws_api_gateway_integration.graphql_write
  ]

  lifecycle {
    create_before_destroy = true
  }

  rest_api_id = aws_api_gateway_rest_api.functions_api.id

  # Cache-busters, derived at plan time. The old pipeline computed these as
  # SHA1s at nix-eval time (terraform/functions-base.nix); the frozen
  # literals they were transcribed from are gone. Any change to the pinned
  # lambda package, the lambda config (DB URL, secrets), or the gateway
  # integrations forces a new deployment here, which re-points the stage.
  triggers = {
    "functions" = sha256(jsonencode([
      aws_lambda_function.graphql.filename,
      aws_lambda_function.graphql.environment,
      aws_lambda_function.outbound_turnstile.filename,
      aws_lambda_function.outbound_turnstile.environment,
    ]))
    "gateway_integrations" = sha256(jsonencode([
      aws_api_gateway_integration.graphql_read.uri,
      aws_api_gateway_integration.graphql_write.uri,
    ]))
  }
}

resource "aws_api_gateway_integration" "graphql_read" {
  http_method             = "ANY"
  integration_http_method = "POST"
  resource_id             = aws_api_gateway_method.graphql_read.resource_id
  rest_api_id             = aws_api_gateway_rest_api.functions_api.id
  type                    = "AWS_PROXY"
  uri                     = aws_lambda_function.graphql.invoke_arn
}

resource "aws_api_gateway_integration" "graphql_write" {
  http_method             = "ANY"
  integration_http_method = "POST"
  resource_id             = aws_api_gateway_method.graphql_write.resource_id
  rest_api_id             = aws_api_gateway_rest_api.functions_api.id
  type                    = "AWS_PROXY"
  uri                     = aws_lambda_function.graphql.invoke_arn
}

resource "aws_api_gateway_method" "graphql_read" {
  authorization = "NONE"
  http_method   = "ANY"
  resource_id   = aws_api_gateway_resource.graphql_read.id
  rest_api_id   = aws_api_gateway_rest_api.functions_api.id
}

resource "aws_api_gateway_method" "graphql_write" {
  authorization = "COGNITO_USER_POOLS"
  authorizer_id = aws_api_gateway_authorizer.functions_api.id
  http_method   = "ANY"
  resource_id   = aws_api_gateway_resource.graphql_write.id
  rest_api_id   = aws_api_gateway_rest_api.functions_api.id
}

resource "aws_api_gateway_resource" "graphql_read" {
  parent_id   = aws_api_gateway_rest_api.functions_api.root_resource_id
  path_part   = "{proxy+}"
  rest_api_id = aws_api_gateway_rest_api.functions_api.id
}

resource "aws_api_gateway_resource" "graphql_write" {
  parent_id   = aws_api_gateway_rest_api.functions_api.root_resource_id
  path_part   = "graphql-edit"
  rest_api_id = aws_api_gateway_rest_api.functions_api.id
}

resource "aws_api_gateway_rest_api" "functions_api" {
  description = "DAILP API for GraphQL endpoints and REST endpoints"

  lifecycle {
    prevent_destroy = false
  }

  name = "${var.name_prefix}-api"
}

resource "aws_api_gateway_stage" "functions_api_stage" {
  deployment_id = aws_api_gateway_deployment.functions_api.id
  rest_api_id   = aws_api_gateway_rest_api.functions_api.id
  stage_name    = var.stage
}
