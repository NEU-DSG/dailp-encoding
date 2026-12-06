# Security groups.

resource "aws_security_group" "mongodb_access" {
  name        = "dailp-dev-mongodb-access"
  description = "Access DAILP MongoDB servers"
  vpc_id      = "vpc-0dev00000000001"

  egress {
    from_port        = 0
    to_port          = 0
    protocol         = "-1"
    cidr_blocks      = ["0.0.0.0/0"]
    ipv6_cidr_blocks = ["::/0"]
    description      = "All egress"
  }

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_security_group" "nixos_test" {
  name        = "dailp-dev-nixos-test"
  description = "MongoDB on NixOS test"
  vpc_id      = "vpc-0dev00000000001"

  lifecycle {
    create_before_destroy = true
  }
}

# The database is reached from the application servers, not from outside.
resource "aws_security_group_rule" "sql_database_external" {
  type                     = "ingress"
  from_port                = 5432
  to_port                  = 5432
  protocol                 = "tcp"
  description              = "RDS external access"
  security_group_id        = aws_security_group.nixos_test.id
  source_security_group_id = aws_security_group.mongodb_access.id
}