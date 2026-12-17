terraform {
  required_providers {
    aws = {
      source = "hashicorp/aws"
    }
  }
}

resource "aws_security_group" "postgres" {
  name        = "${var.name}-postgres"
  description = "Private PostgreSQL; no inbound access until a workload is wired"
  vpc_id      = var.vpc_id
}

resource "aws_db_subnet_group" "postgres" {
  name       = "${var.name}-postgres"
  subnet_ids = var.subnet_ids
}

resource "aws_db_instance" "postgres" {
  identifier     = "${var.name}-postgres"
  engine         = "postgres"
  engine_version = "18"
  instance_class = var.database.instance_class

  allocated_storage = var.database.allocated_storage_gib
  storage_type      = "gp3"
  storage_encrypted = true
  multi_az          = var.database.multi_az

  db_name                     = "dailp"
  username                    = "dailp_admin"
  manage_master_user_password = true

  db_subnet_group_name   = aws_db_subnet_group.postgres.name
  vpc_security_group_ids = [aws_security_group.postgres.id]
  publicly_accessible    = false

  backup_retention_period   = var.disposable ? 1 : 7
  deletion_protection       = !var.disposable
  skip_final_snapshot       = var.disposable
  final_snapshot_identifier = var.disposable ? null : "${var.name}-postgres-final"
}
