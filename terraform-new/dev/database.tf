resource "aws_db_instance" "sql_database" {
  allocated_storage           = 32
  allow_major_version_upgrade = false
  apply_immediately           = true
  auto_minor_version_upgrade  = true
  availability_zone           = "us-east-1a"
  backup_retention_period     = 14
  backup_window               = "07:00-07:59"
  db_subnet_group_name        = "dailp-dev-database"
  engine                      = "postgres"
  engine_version              = "14"
  final_snapshot_identifier   = "dailp-dev-database-primary-final-snapshot"
  identifier                  = "dailp-dev-database-primary"
  instance_class              = "db.t4g.medium"

  lifecycle {
    create_before_destroy = true
  }

  maintenance_window    = "Tue:08:00-Tue:11:00"
  max_allocated_storage = 128
  multi_az              = false
  password              = "dummy-db-password-dev"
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
    "nu:environment"    = "development",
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

  name = "dailp-dev-database"
  subnet_ids = [
    "subnet-0dev00000000001",
    "subnet-0dev00000000002",
    "subnet-0dev00000000003",
  ]

  tags = {
    "Name" = "Subnet Group for DAILP"
  }
}
