output "graphql_cluster_arn" {
  value = module.graphql-api.cluster_arn
}

output "graphql_service_name" {
  value = module.graphql-api.service_name
}

output "smoke_run" {
  value = {
    cluster         = module.graphql-api.cluster_arn
    task_definition = aws_ecs_task_definition.smoke.arn
    network = {
      awsvpcConfiguration = {
        subnets        = sort(tolist(var.foundation.private_subnet_ids))
        securityGroups = [aws_security_group.smoke.id]
        assignPublicIp = "DISABLED"
      }
    }
  }
}
