# Backend (`/backend`)

Mohamed owns `/backend`.

This folder holds the `Python` and `FastAPI` backend, the deterministic Code Verifier, the `Amazon Bedrock` agents, and `Amazon DynamoDB` storage.

## AWS Rules (`team11`)

- Build all AWS resources in `eu-central-1` only.
- Prefix all global resources (`S3` buckets, `IAM` roles, `IAM` policies, `CloudFront` resources) and `DynamoDB` tables with `team11-`.
- Use `eu.` inference profiles only for `Amazon Bedrock` calls.
- Never commit `.env` or any secret key to Git.

## Setup and Check

1. Copy `backend/.env.example` to `backend/.env`.
2. Paste your `AWS_ACCESS_KEY_ID` value and `AWS_SECRET_ACCESS_KEY` value into `backend/.env`.
3. Run the verification script:
   ```powershell
   backend\.venv\Scripts\python.exe backend\verify_aws.py
   ```
