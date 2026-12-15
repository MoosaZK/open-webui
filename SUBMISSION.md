# Submission

## Part 1: AI Hub deployment (AWS)

Based on Open WebUI v0.13.5 (commit 926f826ea). Only the local setup was run; the AWS design is a proposal.

Docs relied on:
- [AWS ECS / Fargate](https://docs.openwebui.com/deployment/aws-ecs/) (written against v0.11.3, so I checked its settings against v0.13.5 in the code)
- [Scaling Open WebUI](https://docs.openwebui.com/getting-started/advanced-topics/scaling/)
- [Scaling & HA (multi-replica)](https://docs.openwebui.com/troubleshooting/multi-replica/)
- [Environment variable reference](https://docs.openwebui.com/reference/env-configuration/)
- [S3 storage](https://docs.openwebui.com/tutorials/maintenance/s3-storage/)

### Initial deployment

Pinned v0.13.5 image on ECS Fargate in private subnets behind an HTTPS ALB (port 8080, health check `/health/db`), RDS PostgreSQL with pgvector (`VECTOR_DB=pgvector`), ElastiCache Redis, S3 for uploads (`STORAGE_PROVIDER=s3`). One parameterised template creates one stack per OpCo. Standard: image version, settings, template. Company-specific: domain, SSO app, database, bucket, secrets.

### Security and data

Login via each OpCo's SSO (OIDC). Secrets (`WEBUI_SECRET_KEY`, `DATABASE_URL`) live in Secrets Manager. Chats and vectors sit in RDS, files in S3. Open WebUI isn't multi-tenant, so each OpCo gets its own instance, database, bucket and task role; the database accepts traffic only from its tasks.

### Update and verification

Test environment, then one pilot OpCo, then the rest, scaled to one task for schema-changing upgrades. Checks: (1) SSO login as admin and normal user proves auth and role limits survived; (2) opening an old chat and uploading a file proves the database and S3 survived migration.

### Recovery

Before updating: RDS snapshot, S3 versioning, current image tag and config, same `WEBUI_SECRET_KEY`. Before rollback: confirm the snapshot restores, since reverting the image doesn't undo database migrations. Assumption: one instance per OpCo is acceptable; reversing migrations is untested.

### Local setup actually run

```
nvm install 22.12.0 && nvm use 22.12.0
cd backend && py -3.12 -m venv .venv && .venv\Scripts\activate
pip install -r requirements.txt
set WEBUI_SECRET_KEY=<random string>
python -m uvicorn open_webui.main:app --port 8080 --reload
npm install && npm run dev        (in the repo root)
```

## Part 2: Improve the AI Hub experience for first-time users

**Branch:** `first-time-user-fix` (based on commit `926f826ea`)

**Files changed:**
- `src/lib/utils/settings-search.ts`
- `src/lib/components/chat/SettingsModal.svelte`
- `src/lib/i18n/locales/en-US/translation.json`

### Before and after

**Before** (searching "shared chats" only filters the tab list):
<img width="1902" height="1029" alt="Before" src="https://github.com/user-attachments/assets/2074b4a9-cdae-48a9-b80e-89b3f54d5702" />

<!-- Add before screenshot here, e.g. ![Before](docs/before.png) -->

**After** (a "Matching settings" list names the setting and its tab):
<img width="1901" height="993" alt="After" src="https://github.com/user-attachments/assets/79baa810-bef0-497c-897e-c099d3517547" />

<!-- Add after screenshot here, e.g. ![After](docs/after.png) -->

### Why this change

Settings has many tabs, and searching "shared chats" only showed a tab name, not the setting itself. I added a "Matching settings" list above the tabs, naming each result and its tab, e.g. "Shared Chats › Data Controls", and opening that tab on click. It only changes how results are shown and uses the same access rules, so restricted settings stay hidden. I checked it by running the app locally and searching several settings. To test whether it helps, I'd give first-time users the task "find where to manage shared chats" and compare time and success rate before and after.
