
name             = "dailp-staging"
enable_turnstile = true

network = {
  vpc_cidr = "10.43.0.0/16"
  nat_az   = "us-east-1a"

  public_subnet_slots = {
    "us-east-1a" = 0
    "us-east-1b" = 3
  }

  private_subnet_slots = {
    "us-east-1a" = 1
    "us-east-1b" = 2
  }
}

database = {
  instance_class        = "db.t4g.small"
  allocated_storage_gib = 20
  multi_az              = false
}
