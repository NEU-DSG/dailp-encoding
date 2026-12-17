output "task_security_group_id" {
  value = aws_security_group.task.id
}

output "load_balancer_dns_name" {
  value = aws_lb.graphql.dns_name
}

output "load_balancer_zone_id" {
  value = aws_lb.graphql.zone_id
}

output "alb_security_group_id" {
  value = aws_security_group.alb.id
}

output "cluster_arn" {
  value = aws_ecs_cluster.graphql.arn
}

output "service_name" {
  value = aws_ecs_service.graphql.name
}
