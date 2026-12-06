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

  triggers = {
    "config"               = "6074ea7e348f9ec0619babb66669f9794804781c",
    "functions"            = "114725c7526b430e2d6b564262029a57cfd6ff4c",
    "gateway_integrations" = "86c4d2633119b0733a24322a54254e39d27a84cc"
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

  name = "dailp-dev-api"
}

resource "aws_api_gateway_stage" "functions_api_stage" {
  deployment_id = aws_api_gateway_deployment.functions_api.id
  rest_api_id   = aws_api_gateway_rest_api.functions_api.id
  stage_name    = "dev"
}
