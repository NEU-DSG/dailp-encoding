terraform {
  required_version = ">= 1.10.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  backend "s3" {}
}

provider "aws" {
  region              = "us-east-1"
  allowed_account_ids = [var.account_id]

  default_tags {
    tags = {
      Project = "DAILP"
      Stack   = var.name
    }
  }
}

resource "aws_vpc" "foundation" {
  cidr_block           = var.network.vpc_cidr
  enable_dns_support   = true
  enable_dns_hostnames = true

  tags = { Name = var.name }
}

resource "aws_internet_gateway" "foundation" {
  vpc_id = aws_vpc.foundation.id
}

resource "aws_subnet" "public" {
  for_each = var.network.public_subnet_slots

  vpc_id            = aws_vpc.foundation.id
  availability_zone = each.key
  cidr_block        = cidrsubnet(aws_vpc.foundation.cidr_block, 4, each.value)

  # Preserve the legacy Name tag on the original public subnet.
  tags = { Name = each.value == 0 ? "${var.name}-public" : "${var.name}-public-${each.key}" }
}

resource "aws_subnet" "private" {
  for_each = var.network.private_subnet_slots

  vpc_id            = aws_vpc.foundation.id
  availability_zone = each.key
  cidr_block        = cidrsubnet(aws_vpc.foundation.cidr_block, 4, each.value)

  tags = { Name = "${var.name}-private-${each.key}" }
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.foundation.id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.foundation.id
  }

  tags = { Name = "${var.name}-public" }
}

resource "aws_route_table_association" "public" {
  for_each = aws_subnet.public

  subnet_id      = each.value.id
  route_table_id = aws_route_table.public.id
}

resource "aws_eip" "nat" {
  domain = "vpc"
}

resource "aws_nat_gateway" "foundation" {
  allocation_id = aws_eip.nat.id
  subnet_id     = aws_route_table_association.public[var.network.nat_az].subnet_id
}

resource "aws_route_table" "private" {
  vpc_id = aws_vpc.foundation.id

  route {
    cidr_block     = "0.0.0.0/0"
    nat_gateway_id = aws_nat_gateway.foundation.id
  }
}

resource "aws_route_table_association" "private" {
  for_each = aws_subnet.private

  subnet_id      = each.value.id
  route_table_id = aws_route_table.private.id
}

resource "aws_ecr_repository" "graphql" {
  name                 = "${var.name}-graphql"
  image_tag_mutability = "IMMUTABLE"
}

module "database" {
  source = "../modules/database"

  name       = var.name
  vpc_id     = aws_vpc.foundation.id
  subnet_ids = [for subnet in aws_subnet.private : subnet.id]
  database   = var.database
  disposable = var.disposable
}

resource "aws_secretsmanager_secret" "app_database_url" {
  name_prefix = "${var.name}-database-url-"
  description = "JSON password secret for the GraphQL database login"
}

resource "aws_secretsmanager_secret" "migration_database_url" {
  name_prefix = "${var.name}-migration-database-url-"
  description = "JSON password secret for the SQLx migration job"
}

resource "aws_secretsmanager_secret" "turnstile" {
  count       = var.enable_turnstile ? 1 : 0
  name        = "${var.name}-turnstile"
  description = "Turnstile Siteverify key, populated outside Terraform"
}
