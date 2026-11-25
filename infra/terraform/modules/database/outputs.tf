output "address" {
  value = aws_db_instance.postgres.address
}

output "security_group_id" {
  value = aws_security_group.postgres.id
}

output "admin_secret_arn" {
  value = aws_db_instance.postgres.master_user_secret[0].secret_arn
}
