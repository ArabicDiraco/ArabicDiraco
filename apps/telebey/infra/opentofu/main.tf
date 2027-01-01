# Telebey Reproducible Infrastructure as Code (OpenTofu / Terraform >= 1.7)
# Multi-region blueprint: AWS Singapore (ap-southeast-1 primary) + Frankfurt (eu-central-1 DR).
#
# Governance:
# - Never apply directly to production without PR review + `tofu plan` + LEVEL_3_HUMAN_APPROVAL.
# - All secrets are injected via AWS Secrets Manager / Vault references — never stored in .tf or state.

terraform {
  required_version = ">= 1.7.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.70"
    }
  }
}

provider "aws" {
  region = var.primary_region
  default_tags {
    tags = {
      Platform    = "telebey"
      Environment = var.environment
      ManagedBy   = "opentofu"
    }
  }
}

provider "aws" {
  alias  = "dr"
  region = var.dr_region
  default_tags {
    tags = {
      Platform    = "telebey"
      Environment = var.environment
      Role        = "disaster-recovery"
      ManagedBy   = "opentofu"
    }
  }
}

# Encrypted off-host backup bucket with versioning & server-side AES-256 encryption (RPO <= 6h)
resource "aws_s3_bucket" "telebey_backups" {
  bucket        = "telebey-${var.environment}-encrypted-backups"
  force_destroy = false
}

resource "aws_s3_bucket_versioning" "telebey_backups" {
  bucket = aws_s3_bucket.telebey_backups.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "telebey_backups" {
  bucket = aws_s3_bucket.telebey_backups.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_public_access_block" "telebey_backups" {
  bucket                  = aws_s3_bucket.telebey_backups.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# Cross-region DR backup bucket (Frankfurt eu-central-1)
resource "aws_s3_bucket" "telebey_backups_dr" {
  provider      = aws.dr
  bucket        = "telebey-${var.environment}-encrypted-backups-dr"
  force_destroy = false
}

resource "aws_s3_bucket_public_access_block" "telebey_backups_dr" {
  provider                = aws.dr
  bucket                  = aws_s3_bucket.telebey_backups_dr.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# Least-privilege firewall security group (only 80/443 public; admin/metrics strictly restricted)
resource "aws_security_group" "telebey_edge" {
  name        = "telebey-${var.environment}-edge-sg"
  description = "Telebey public HTTPS edge & restricted ops access"
  vpc_id      = var.vpc_id

  ingress {
    description = "HTTPS public traffic"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  ingress {
    description = "HTTP redirect to HTTPS"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  ingress {
    description = "SSH / Ops strictly from approved admin CIDR"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = var.admin_cidr_blocks
  }

  egress {
    description = "Outbound HTTPS & telecom provider APIs"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

output "backup_bucket_primary" {
  value = aws_s3_bucket.telebey_backups.bucket
}

output "backup_bucket_dr" {
  value = aws_s3_bucket.telebey_backups_dr.bucket
}

output "edge_security_group_id" {
  value = aws_security_group.telebey_edge.id
}
