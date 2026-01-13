# TikTok Pacing Copilot (Node.js + MongoDB)

Lag-aware pacing assistant for TikTok campaigns. Stores **snapshots**, computes **W0/W1/W2**, assigns **status + suggested action**, and exposes a **War Room API**.

## Quick start

```bash
npm i
cp .env.example .env
npm run dev
```

Seed a demo account (optional):
```bash
npm run seed
```

Manual pull (optional):
```bash
npm run pull-now
```

## API
- GET `/health`
- POST `/jobs/pull-now`
- GET `/war-room?account_id=<account_uuid>`
- GET `/campaign/:id`

Admin (bootstrap):
- POST `/admin/accounts`
- POST `/admin/accounts/:id/config`
- POST `/admin/accounts/:id/overrides/:tiktok_campaign_id`
- POST `/admin/campaigns/:id/flags`

## TikTok integration
Default is mock mode (`TIKTOK_MOCK=true`). Replace `src/services/tiktokClient.js` to call TikTok Reporting API.
