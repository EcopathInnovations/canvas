#!/usr/bin/env bash
# Deploys the dashboard to Cloud Run behind Google sign-in (IAP).
#
#   PROJECT=my-gcp-project ALLOWED="user:ceo@ecopath.earth,user:cto@ecopath.earth" deploy/cloud-run.sh
#
# First run also: enables the APIs, creates a service account, and copies the three Zoho
# secrets from backend/.env into Secret Manager. Later runs only rebuild and redeploy.
# Needs the gcloud CLI, signed in (`gcloud auth login`). IAP on Cloud Run needs the project to
# sit inside a Google Cloud organization (e.g. the ecopath.earth Workspace).
set -euo pipefail

PROJECT="${PROJECT:?set PROJECT to the GCP project id}"
REGION="${REGION:-asia-south1}"          # Mumbai
SERVICE="${SERVICE:-ecopath-dashboard}"
ALLOWED="${ALLOWED:-}"                   # comma-separated IAM members allowed through IAP
SA="${SERVICE}@${PROJECT}.iam.gserviceaccount.com"
ENV_FILE="$(dirname "$0")/../backend/.env"

gc() { gcloud --project "$PROJECT" "$@"; }

echo "→ Enabling APIs"
gc services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
  secretmanager.googleapis.com iap.googleapis.com cloudresourcemanager.googleapis.com

echo "→ Service account"
gc iam service-accounts describe "$SA" >/dev/null 2>&1 ||
  gc iam service-accounts create "$SERVICE" --display-name "ECOPATH dashboard (Cloud Run)"

# Builds run as their own account: new projects give the default build account no permissions.
BUILD_SA="${SERVICE}-build@${PROJECT}.iam.gserviceaccount.com"
gc iam service-accounts describe "$BUILD_SA" >/dev/null 2>&1 ||
  gc iam service-accounts create "${SERVICE}-build" --display-name "ECOPATH dashboard (Cloud Build)"
gc projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$BUILD_SA" \
  --role roles/run.builder --condition None >/dev/null

echo "→ Secrets"
for name in ZOHO_CLIENT_ID ZOHO_CLIENT_SECRET ZOHO_REFRESH_TOKEN; do
  secret="$(echo "$name" | tr '[:upper:]_' '[:lower:]-')"
  if ! gc secrets describe "$secret" >/dev/null 2>&1; then
    value="$(grep -E "^${name}=" "$ENV_FILE" | head -1 | cut -d= -f2-)"
    [ -n "$value" ] || { echo "$name is empty in backend/.env" >&2; exit 1; }
    printf '%s' "$value" | gc secrets create "$secret" --replication-policy=automatic --data-file=-
  fi
  gc secrets add-iam-policy-binding "$secret" --member "serviceAccount:$SA" \
    --role roles/secretmanager.secretAccessor >/dev/null
done

echo "→ Build and deploy"
# max-instances 1: the Zoho cache is in memory, one instance keeps it warm and API usage low.
gcloud beta run deploy "$SERVICE" --project "$PROJECT" --region "$REGION" --source . \
  --service-account "$SA" \
  --build-service-account "projects/${PROJECT}/serviceAccounts/${BUILD_SA}" \
  --no-allow-unauthenticated --iap \
  --min-instances 0 --max-instances 1 --memory 512Mi \
  --set-env-vars "ZOHO_ORG_ID=60076310109,CACHE_TTL=300" \
  --set-secrets "ZOHO_CLIENT_ID=zoho-client-id:latest,ZOHO_CLIENT_SECRET=zoho-client-secret:latest,ZOHO_REFRESH_TOKEN=zoho-refresh-token:latest"

echo "→ Let IAP call the service"
number="$(gc projects describe "$PROJECT" --format='value(projectNumber)')"
gc beta services identity create --service iap.googleapis.com >/dev/null 2>&1 || true
gcloud run services add-iam-policy-binding "$SERVICE" --project "$PROJECT" --region "$REGION" \
  --member "serviceAccount:service-${number}@gcp-sa-iap.iam.gserviceaccount.com" \
  --role roles/run.invoker >/dev/null

if [ -n "$ALLOWED" ]; then
  echo "→ Allowing: $ALLOWED"
  IFS=, read -ra members <<<"$ALLOWED"
  for m in "${members[@]}"; do
    gcloud iap web add-iam-policy-binding --project "$PROJECT" --resource-type cloud-run \
      --service "$SERVICE" --region "$REGION" --member "$m" \
      --role roles/iap.httpsResourceAccessor >/dev/null
  done
fi

url="$(gc run services describe "$SERVICE" --region "$REGION" --format='value(status.url)')"
echo "✓ Deployed: $url  (Google sign-in required)"
