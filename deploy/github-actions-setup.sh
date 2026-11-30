#!/usr/bin/env bash
# One-time: lets GitHub Actions in EcopathInnovations/canvas deploy to Cloud Run without any stored key
# (Workload Identity Federation). Run after deploy/cloud-run.sh has created the service once.
#
#   PROJECT=canvas-516310 deploy/github-actions-setup.sh
set -euo pipefail

PROJECT="${PROJECT:?set PROJECT to the GCP project id}"
REPO="${REPO:-EcopathInnovations/canvas}"
SERVICE="${SERVICE:-ecopath-dashboard}"
POOL=github
PROVIDER=github
DEPLOYER="${SERVICE}-deployer"
DEPLOYER_SA="${DEPLOYER}@${PROJECT}.iam.gserviceaccount.com"
RUNTIME_SA="${SERVICE}@${PROJECT}.iam.gserviceaccount.com"
BUILD_SA="${SERVICE}-build@${PROJECT}.iam.gserviceaccount.com"

gc() { gcloud --project "$PROJECT" "$@"; }
gc services enable iamcredentials.googleapis.com sts.googleapis.com

echo "→ Deployer service account"
gc iam service-accounts describe "$DEPLOYER_SA" >/dev/null 2>&1 ||
  gc iam service-accounts create "$DEPLOYER" --display-name "GitHub Actions deployer"
for role in roles/run.sourceDeveloper roles/serviceusage.serviceUsageConsumer; do
  gc projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$DEPLOYER_SA" \
    --role "$role" --condition None >/dev/null
done
# It deploys the service as the runtime account and builds as the build account.
for sa in "$RUNTIME_SA" "$BUILD_SA"; do
  gc iam service-accounts add-iam-policy-binding "$sa" --member "serviceAccount:$DEPLOYER_SA" \
    --role roles/iam.serviceAccountUser >/dev/null
done

echo "→ Workload identity pool for $REPO"
gc iam workload-identity-pools describe "$POOL" --location global >/dev/null 2>&1 ||
  gc iam workload-identity-pools create "$POOL" --location global --display-name "GitHub Actions"
gc iam workload-identity-pools providers describe "$PROVIDER" --location global \
  --workload-identity-pool "$POOL" >/dev/null 2>&1 ||
  gc iam workload-identity-pools providers create-oidc "$PROVIDER" --location global \
    --workload-identity-pool "$POOL" --display-name "GitHub" \
    --issuer-uri "https://token.actions.githubusercontent.com" \
    --attribute-mapping "google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.ref=assertion.ref" \
    --attribute-condition "assertion.repository == '${REPO}' && assertion.ref == 'refs/heads/main'"

number="$(gc projects describe "$PROJECT" --format='value(projectNumber)')"
pool_id="projects/${number}/locations/global/workloadIdentityPools/${POOL}"
gc iam service-accounts add-iam-policy-binding "$DEPLOYER_SA" \
  --member "principalSet://iam.googleapis.com/${pool_id}/attribute.repository/${REPO}" \
  --role roles/iam.workloadIdentityUser >/dev/null

echo "✓ Done. In .github/workflows/deploy.yml use:"
echo "  workload_identity_provider: ${pool_id}/providers/${PROVIDER}"
echo "  service_account: ${DEPLOYER_SA}"
