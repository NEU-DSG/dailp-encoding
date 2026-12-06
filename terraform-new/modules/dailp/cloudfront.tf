resource "aws_cloudfront_distribution" "media_distribution" {
  default_cache_behavior {
    allowed_methods = [
      "DELETE",
      "GET",
      "HEAD",
      "OPTIONS",
      "PATCH",
      "POST",
      "PUT",
    ]
    cache_policy_id = "658327ea-f89d-4fab-a63d-7e88639e58f6"
    cached_methods = [
      "GET",
      "HEAD",
    ]
    origin_request_policy_id = "88a5eaf4-2fd4-4709-b370-b4c650ea3fcf"
    target_origin_id         = "${aws_s3_bucket.media_storage.id}.s3.${aws_s3_bucket.media_storage.region}.amazonaws.com"
    viewer_protocol_policy   = "redirect-to-https"
  }

  enabled = true

  origin {
    domain_name              = "${aws_s3_bucket.media_storage.id}.s3.${aws_s3_bucket.media_storage.region}.amazonaws.com"
    origin_access_control_id = aws_cloudfront_origin_access_control.media_access_control.id
    origin_id                = "${aws_s3_bucket.media_storage.id}.s3.${aws_s3_bucket.media_storage.region}.amazonaws.com"
  }

  price_class = "PriceClass_All"

  restrictions {
    geo_restriction {
      locations        = []
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }
}

resource "aws_cloudfront_origin_access_control" "media_access_control" {
  description                       = "Cloudfront DAILP media access"
  name                              = "${local.media_bucket_name}.s3.us-east-1.amazonaws.com"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}
