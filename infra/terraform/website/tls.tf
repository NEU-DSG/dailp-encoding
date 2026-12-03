locals {
  website_hostname   = "staging.captainslog.website"
  website_validation = one(aws_acm_certificate.website.domain_validation_options)
}

data "aws_route53_zone" "website" {
  name         = local.website_hostname
  private_zone = false
}

resource "aws_acm_certificate" "website" {
  domain_name       = local.website_hostname
  validation_method = "DNS"

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_route53_record" "website_validation" {
  zone_id = data.aws_route53_zone.website.zone_id
  name    = local.website_validation.resource_record_name
  type    = local.website_validation.resource_record_type
  records = [local.website_validation.resource_record_value]
  ttl     = 300
}

resource "aws_acm_certificate_validation" "website" {
  certificate_arn         = aws_acm_certificate.website.arn
  validation_record_fqdns = [aws_route53_record.website_validation.fqdn]
}
