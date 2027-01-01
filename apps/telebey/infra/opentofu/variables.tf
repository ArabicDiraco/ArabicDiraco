variable "environment" {
  description = "Target environment (development | staging | production)"
  type        = string
  validation {
    condition     = contains(["development", "staging", "production"], var.environment)
    error_message = "environment must be development, staging, or production."
  }
}

variable "primary_region" {
  description = "Primary AWS region (Singapore)"
  type        = string
  default     = "ap-southeast-1"
}

variable "dr_region" {
  description = "Secondary DR AWS region (Frankfurt)"
  type        = string
  default     = "eu-central-1"
}

variable "vpc_id" {
  description = "Target VPC identifier"
  type        = string
}

variable "admin_cidr_blocks" {
  description = "Strict IP allowlist for SSH/admin ingress (never 0.0.0.0/0)"
  type        = list(string)
}
