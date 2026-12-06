output "access_security_group_id" {
  value = module.dailp.access_security_group_id
}

output "backup_bucket_name" {
  value = module.backups_bucket.bucket_name
}

output "bastion_id" {
  value = module.dailp.bastion_id
}

output "bastion_ip" {
  value = module.dailp.bastion_ip
}

output "cloudfront_distro_url" {
  value = module.dailp.cloudfront_distro_url
}

output "database_address" {
  value = module.dailp.database_address
}

output "functions_url" {
  value = module.dailp.functions_url
}