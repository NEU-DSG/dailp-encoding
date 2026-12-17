# TODO update this to be able to create roles for PROD
output "plan_role_arn" {
  description = "Role ARN for the STAGING_PLAN_ROLE_ARN GitHub repository secret."
  value       = aws_iam_role.release["plan"].arn
}

output "deploy_role_arn" {
  description = "Role ARN for the STAGING_DEPLOY_ROLE_ARN staging environment secret."
  value       = aws_iam_role.release["deploy"].arn
}
