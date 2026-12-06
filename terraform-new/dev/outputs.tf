output "access_security_group_id" {
  value = aws_security_group.nixos_test.id
}
output "backup_bucket_name" {
  value = module.backups_bucket.bucket_name
}
output "bastion_id" {
  value = module.bastion_host.instance_id
}
output "bastion_ip" {
  value = module.bastion_host.public_ip
}
output "cloudfront_distro_url" {
  value = aws_cloudfront_distribution.media_distribution.domain_name
}
output "database_address" {
  value = aws_db_instance.sql_database.address
}
output "functions_url" {
  value = aws_api_gateway_stage.functions_api_stage.invoke_url
}
