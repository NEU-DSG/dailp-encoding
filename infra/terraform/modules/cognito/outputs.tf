output "user_pool_id" {
  value = aws_cognito_user_pool.staging.id
}

output "user_pool_client_id" {
  value = aws_cognito_user_pool_client.website.id
}
