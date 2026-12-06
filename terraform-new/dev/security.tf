resource "aws_security_group" "mongodb_access" {
  description = "Access DAILP MongoDB servers"

  egress {
    cidr_blocks = [
      "0.0.0.0/0",
    ]
    description = "All egress"
    from_port   = 0
    ipv6_cidr_blocks = [
      "::/0",
    ]
    prefix_list_ids = []
    protocol        = "-1"
    security_groups = []
    self            = false
    to_port         = 0
  }

  lifecycle {
    create_before_destroy = true
  }

  name   = "dailp-dev-mongodb-access"
  vpc_id = "vpc-0dev00000000001"
}

resource "aws_security_group" "nixos_test" {
  description = "MongoDB on NixOS test"

  lifecycle {
    create_before_destroy = true
  }

  name   = "dailp-dev-nixos-test"
  vpc_id = "vpc-0dev00000000001"
}

resource "aws_security_group_rule" "sql_database_external" {
  description              = "RDS external access"
  from_port                = 5432
  protocol                 = "tcp"
  security_group_id        = aws_security_group.nixos_test.id
  source_security_group_id = aws_security_group.mongodb_access.id
  to_port                  = 5432
  type                     = "ingress"
}
