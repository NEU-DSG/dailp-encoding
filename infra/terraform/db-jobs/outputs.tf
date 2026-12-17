output "run" {
  value = {
    cluster = aws_ecs_cluster.jobs.arn
    task_definitions = {
      for name, task in aws_ecs_task_definition.job : name => task.arn
    }
    network = {
      awsvpcConfiguration = {
        subnets        = var.foundation.private_subnet_ids
        securityGroups = [aws_security_group.jobs.id]
        assignPublicIp = "DISABLED"
      }
    }
  }
}
