resource "aws_amplify_app" "dailp" {
  build_spec = "{\"customHeaders\":[{\"headers\":[{\"key\":\"Cache-Control\",\"value\":\"public, max-age=0, must-revalidate\"}],\"pattern\":\"**/*.{json,html}\"}],\"env\":{\"variables\":{\"CF_URL\":\"${aws_cloudfront_distribution.media_distribution.domain_name}\",\"DAILP_API_URL\":\"${aws_api_gateway_stage.functions_api_stage.invoke_url}\",\"DAILP_AWS_REGION\":\"us-east-1\",\"DAILP_IDENTITY_POOL\":\"${aws_cognito_identity_pool.main.id}\",\"DAILP_USER_POOL\":\"${aws_cognito_user_pool.main.id}\",\"DAILP_USER_POOL_CLIENT\":\"${aws_cognito_user_pool_client.main.id}\",\"TF_STAGE\":\"dev\",\"TURNSTILE_SITE_KEY\":\"dummy-turnstile-site-dev\",\"VITE_DEPLOYMENT_ENV\":\"dev\"}},\"frontend\":{\"artifacts\":{\"baseDirectory\":\"website/public\",\"files\":[\"**/*\"]},\"cache\":{\"paths\":[\"website/node_modules\",\"target\"]},\"phases\":{\"build\":{\"commands\":[\"curl https://sh.rustup.rs -sSf | sh -s -- -y\",\"source $HOME/.cargo/env\",\"cd website\",\"yarn install\",\"yarn build\",\"cd ..\"]}}},\"version\":\"1\"}"


  custom_rule {
    source = "/<*>"
    status = "404-200"
    target = "/404.html"
  }

  custom_rule {
    source = "/api/<*>"
    status = "200"
    target = "${aws_api_gateway_stage.functions_api_stage.invoke_url}/<*>"

  }

  custom_rule {
    source = "/graphql"
    status = "200"
    target = "${aws_api_gateway_stage.functions_api_stage.invoke_url}/graphql"
  }

  description          = "Digital Archive of Indigenous Language Persistence"
  iam_service_role_arn = aws_iam_role.amplify_role.arn

  lifecycle {
    prevent_destroy = false
  }

  name        = "dailp-dev"
  oauth_token = "dummy-oauth-token-dev"
  repository  = "https://github.com/dummy/dailp-encoding-dev.git"
}

resource "aws_amplify_branch" "current_stage" {
  app_id                      = aws_amplify_app.dailp.id
  branch_name                 = "main"
  description                 = "Primary Deployment Branch"
  enable_auto_build           = false
  enable_pull_request_preview = true
  framework                   = "Web"
  stage                       = "DEVELOPMENT"
}

resource "aws_amplify_domain_association" "current_stage_domain" {
  app_id      = aws_amplify_app.dailp.id
  domain_name = "dev.dailp.northeastern.edu"

  sub_domain {
    branch_name = aws_amplify_branch.current_stage.branch_name
    prefix      = ""
  }

  wait_for_verification = false
}

