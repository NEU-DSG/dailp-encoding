# TODO temporary to replace with real apex or not at all
resource "aws_route53_zone" "apex" {
  name = "captainslog.website"

  lifecycle {
    prevent_destroy = true
  }
}

resource "aws_route53_record" "staging_delegation" {
  zone_id = aws_route53_zone.apex.zone_id
  name    = aws_route53_zone.public.name
  type    = "NS"
  ttl     = 300
  records = aws_route53_zone.public.name_servers
}

output "apex_name_servers" {
  value = aws_route53_zone.apex.name_servers
}
