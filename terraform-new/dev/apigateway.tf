# API Gateway — the GraphQL read/write endpoints.

resource "aws_api_gateway_rest_api" "functions_api" {
  name        = "dailp-dev-api"
  description = "DAILP API for GraphQL endpoints and REST endpoints"

  lifecycle {
    prevent_destroy = false
  }
}

resource "aws_api_gateway_resource" "graphql_read" {
  rest_api_id = aws_api_gateway_rest_api.functions_api.id
  parent_id   = aws_api_gateway_rest_api.functions_api.root_resource_id
  path_part   = "{proxy+}"
}

resource "aws_api_gateway_resource" "graphql_write" {
  rest_api_id = aws_api_gateway_rest_api.functions_api.id
  parent_id   = aws_api_gateway_rest_api.functions_api.root_resource_id
  path_part   = "graphql-edit"
}

resource "aws_api_gateway_authorizer" "functions_api" {
  name          = "DailpUserPoolAuthorizer"
  rest_api_id   = aws_api_gateway_rest_api.functions_api.id
  type          = "COGNITO_USER_POOLS"
  provider_arns = [aws_cognito_user_pool.main.arn]
}

resource "aws_api_gateway_method" "graphql_read" {
  rest_api_id   = aws_api_gateway_rest_api.functions_api.id
  resource_id   = aws_api_gateway_resource.graphql_read.id
  http_method   = "ANY"
  authorization = "NONE"
}

resource "aws_api_gateway_method" "graphql_write" {
  rest_api_id   = aws_api_gateway_rest_api.functions_api.id
  resource_id   = aws_api_gateway_resource.graphql_write.id
  http_method   = "ANY"
  authorization = "COGNITO_USER_POOLS"
  authorizer_id = aws_api_gateway_authorizer.functions_api.id
}

resource "aws_api_gateway_integration" "graphql_read" {
  rest_api_id = aws_api_gateway_rest_api.functions_api.id
  resource_id = aws_api_gateway_method.graphql_read.resource_id
  http_method = aws_api_gateway_method.graphql_read.http_method

  integration_http_method = "POST"
  type                    = "AWS_PROXY"
  uri                     = aws_lambda_function.graphql.invoke_arn
}

resource "aws_api_gateway_integration" "graphql_write" {
  rest_api_id = aws_api_gateway_rest_api.functions_api.id
  resource_id = aws_api_gateway_method.graphql_write.resource_id
  http_method = aws_api_gateway_method.graphql_write.http_method

  integration_http_method = "POST"
  type                    = "AWS_PROXY"
  uri                     = aws_lambda_function.graphql.invoke_arn
}

# The deployment's triggers are static strings, so Terraform cannot infer that
# it must wait for the integrations and the CORS modules. Name them explicitly.
resource "aws_api_gateway_deployment" "functions_api" {
  rest_api_id = aws_api_gateway_rest_api.functions_api.id

  depends_on = [
    module.graphql_read_cors,
    aws_api_gateway_integration.graphql_read,
    module.graphql_write_cors,
    aws_api_gateway_integration.graphql_write,
  ]

  triggers = {
    config               = "6074ea7e348f9ec0619babb66669f9794804781c"
    functions            = "114725c7526b430e2d6b564262029a57cfd6ff4c"
    gateway_integrations = "86c4d2633119b0733a24322a54254e39d27a84cc"
  }

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_api_gateway_stage" "functions_api_stage" {
  rest_api_id   = aws_api_gateway_rest_api.functions_api.id
  deployment_id = aws_api_gateway_deployment.functions_api.id
  stage_name    = "dev"
}