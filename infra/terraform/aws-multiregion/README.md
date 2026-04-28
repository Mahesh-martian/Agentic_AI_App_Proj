# AWS Multi-Region Deployment Runbook

This folder contains a production rollout baseline for managed data-plane resources.

## Resources provisioned

- Aurora PostgreSQL Global Cluster identifier.
- Multi-AZ ElastiCache Redis replication group.

## Prerequisites

- Terraform >= 1.6
- AWS credentials with least-privilege provisioning rights
- Remote state bucket and lock table

## 1) Configure remote state

Copy `backend.hcl.example` to `backend.hcl` and set your values.

## 2) Configure environment values

Copy `terraform.tfvars.example` to `terraform.tfvars` and provide strong credentials.

## 3) Initialize and validate

Run from this folder:

- terraform init -backend-config=backend.hcl
- terraform fmt -recursive
- terraform validate

## 4) Plan and apply

- terraform plan -var-file=terraform.tfvars -out=tfplan
- terraform apply tfplan

## 5) Capture outputs

- terraform output global_cluster_id
- terraform output redis_primary_endpoint

Use these values to set application configuration:

- DATABASE_URL points to Aurora writer endpoint (created in downstream cluster module).
- REDIS_URL points to redis primary endpoint.

## Recommended next production steps

- Add network module with private subnets and NAT strategy.
- Add KMS CMKs for RDS/Redis encryption controls.
- Add RDS cluster and instances attached to this global cluster.
- Add ECS or EKS module for API and worker workloads.
- Add Route53 latency routing and health checks for active/passive cutover.
- Add disaster recovery game-days and failover playbooks.
