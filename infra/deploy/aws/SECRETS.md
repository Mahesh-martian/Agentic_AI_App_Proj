# AWS Secrets Required

Create these secrets in AWS Secrets Manager:

- OPENAI_API_KEY
- JWT_SECRET

Application behavior:

- The API reads OPENAI_API_KEY via SECRET_PROVIDER=aws in runtime.
- JWT_SECRET can be supplied directly or managed through task-definition secret env injection.

Suggested IAM policy scope for runtime role:

- secretsmanager:GetSecretValue on specific secret ARNs only.
- kms:Decrypt for keys used by those secrets.
