# canvas

ECOPATH founders' dashboard: a standalone web app replacing the v1 Claude dashboard artifact.
Reads Zoho Books (read-only) and shows P&L, cash, client and vendor ledgers, orders, POs and expenses,
with the client as the main drill-down. Installable on a phone.

## Run it

Needs Node 20.6 or later.

```bash
npm install
cp .env.example backend/.env   # fill in the Zoho Self Client values
npm run dev                    # API on :3001, app on http://localhost:5173
```

Without Zoho credentials the app still starts; data panels say Zoho isn't configured.

Other commands: `npm test` (backend tests), `npm run build && npm start` (one server on :3001 serving the built app).

### Zoho credentials

Create a **Self Client** in the Zoho API console (api-console.zoho.in), generate a code with scope
`ZohoBooks.fullaccess.READ`, exchange it for a refresh token, and put client id, secret and refresh token in
`backend/.env`. Never commit that file.

## Deploy (Google Cloud Run)

One container (`Dockerfile`): the backend serves the built app. It sits behind Google sign-in (IAP), so
only the accounts you allow can open it. The Zoho values go from `backend/.env` into Secret Manager;
nothing secret is uploaded with the source.

```bash
gcloud auth login
PROJECT=your-gcp-project ALLOWED="user:a@ecopath.earth,user:b@ecopath.earth" deploy/cloud-run.sh
```

Region defaults to `asia-south1` (Mumbai). **Every push to `main` redeploys automatically**
(`.github/workflows/deploy.yml`: tests, then build and deploy). GitHub signs in to Google Cloud with Workload
Identity Federation, set up once by `deploy/github-actions-setup.sh`; no keys are stored in GitHub. Only `main`
of this repo can deploy. You can also re-run the deploy command above by hand. To change a Zoho secret later:
`printf '%s' NEW_VALUE | gcloud secrets versions add zoho-client-secret --data-file=-`, then redeploy.
Allow another person: `gcloud iap web add-iam-policy-binding --resource-type cloud-run --service ecopath-dashboard --region asia-south1 --member user:them@ecopath.earth --role roles/iap.httpsResourceAccessor`.

## What's where

| Path | Contents |
|---|---|
| `backend/` | Express API: Zoho client, the 19 data sources, loaders, business calcs |
| `frontend/` | Vite + React app, one page per tab, PWA files |
| `docs/porting-guide.md` | How v1 worked, data model, business definitions |
| `reference/v1/` | The v1 artifact export, unchanged, for reference |
| `CLAUDE.md` | Context and rules for Claude Code |
