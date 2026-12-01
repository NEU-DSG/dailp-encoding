resource "aws_route53_zone" "api_private" {
  name = local.release_config.graphql.api_hostname

  vpc {
    vpc_id = var.foundation.vpc_id
  }
}

resource "aws_route53_record" "api_private" {
  zone_id = aws_route53_zone.api_private.zone_id
  name    = local.release_config.graphql.api_hostname
  type    = "A"

  alias {
    name                   = module.graphql-api.load_balancer_dns_name
    zone_id                = module.graphql-api.load_balancer_zone_id
    evaluate_target_health = false
  }
}
