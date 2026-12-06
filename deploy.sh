#!/usr/bin/env bash
# Deploy GlobalComp (v2 static app) to Cloud Run.
# Always pin Homebrew Python — gcloud's bundled venv pyOpenSSL dies
# (GEN_EMAIL / "invalid_grant" that is NOT an expired login).
set -euo pipefail

export CLOUDSDK_PYTHON="${CLOUDSDK_PYTHON:-/opt/homebrew/bin/python3}"

PROJECT_ID="khait-personal"
REGION="us-west1"
SERVICE_NAME="compensation-calculator"
REPOSITORY="compensation-calculator"
IMAGE="${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPOSITORY}/${SERVICE_NAME}"

gcloud artifacts repositories create "${REPOSITORY}" \
    --repository-format=docker \
    --location="${REGION}" \
    --project="${PROJECT_ID}" \
    --description="Repository for compensation calculator" \
    --quiet || true

gcloud builds submit --project="${PROJECT_ID}" --tag "${IMAGE}"

gcloud run deploy "${SERVICE_NAME}" \
  --image "${IMAGE}" \
  --platform managed \
  --region "${REGION}" \
  --project "${PROJECT_ID}" \
  --port 8080 \
  --allow-unauthenticated
