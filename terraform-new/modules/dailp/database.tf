resource "aws_db_instance" "sql_database" {
  allocated_storage           = 32
  allow_major_version_upgrade = false
  apply_immediately           = true
  auto_minor_version_upgrade  = true
  availability_zone           = var.availability_zone
  backup_retention_period     = 14
  backup_window               = "07:00-07:59"
  db_subnet_group_name        = local.db_name
  engine                      = "postgres"
  engine_version              = "14"
  final_snapshot_identifier   = "${local.db_name}-primary-final-snapshot"
  identifier                  = "${local.db_name}-primary"
  instance_class              = "db.t4g.medium"

  lifecycle {
    create_before_destroy = true
  }

  maintenance_window    = "Tue:08:00-Tue:11:00"
  max_allocated_storage = 128
  multi_az              = false
  password              = var.db_password
  port                  = 5432
  publicly_accessible   = false
  storage_encrypted     = true
  storage_type          = "gp2"

  tags = {
    "Name"              = "DAILP-db",
    "nu:account-code"   = "0000000",
    "nu:application"    = "dailp-app",
    "nu:backups"        = "no",
    "nu:creator"        = "sysna.trevino",
    "nu:department"     = "library",
    "nu:environment"    = var.nu_environment,
    "nu:function"       = "database",
    "nu:index"          = "256150",
    "nu:index-division" = "0000000",
    "nu:notification"   = "n.trevino@northeastern.edu",
    "nu:owner"          = "dailp",
    "nu:project"        = "dailp"
  }

  username = "dailp"
  vpc_security_group_ids = [
    "${aws_security_group.nixos_test.id}",
  ]
}

resource "aws_db_subnet_group" "sql_database" {
  lifecycle {
    create_before_destroy = true
  }

  name       = local.db_name
  subnet_ids = var.app_subnet_ids

  tags = {
    "Name" = "Subnet Group for DAILP"
  }
}
