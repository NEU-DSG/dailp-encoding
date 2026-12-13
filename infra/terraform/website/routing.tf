resource "aws_cloudfront_function" "rewrite_index" {
  name    = "dailp-${local.release_config.environment}-website-clean-urls"
  runtime = "cloudfront-js-2.0"
  comment = "Serve prerendered index.html files at clean page URLs"
  publish = true
  code    = file("${path.module}/rewrite-index.mjs")
}
