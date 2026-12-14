output "foundation" {
  value = {
    vpc_id                  = aws_vpc.foundation.id
    private_subnet_ids      = [for subnet in aws_subnet.private : subnet.id]
    public_subnet_ids       = [for subnet in aws_subnet.public : subnet.id]
    ecr_repository_url      = aws_ecr_repository.graphql.repository_url
    postgres_address        = module.database.address
    database_security_group = module.database.security_group_id
    rds_admin_secret_arn    = module.database.admin_secret_arn
    database_url_secret_arn = aws_secretsmanager_secret.app_database_url.arn
    migration_database_url_secret_arn = aws_secretsmanager_secret.migration_database_url.arn
    turnstile_secret_arn              = one(aws_secretsmanager_secret.turnstile[*].arn)
  }
}
