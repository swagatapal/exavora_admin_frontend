# Exvora Admin Panel (React + Ant Design)

Role-based admin dashboard for the Exvora platform. Every menu item and route is gated by the admin's permissions from the backend.

```bash
cp .env.example .env    # VITE_API_URL=http://localhost:3000/api/v1
npm install
npm run dev             # http://localhost:5173  (log in with SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD)
npm run build
```

Add `http://localhost:5173` to the backend's `CORS_ORIGINS`.

| Area | Screens |
|---|---|
| Content | Category tree, subjects & topics, question bank (editor, translations, Excel/CSV import, duplicates, revisions, AI draft explanations), exam builder (fixed / rule-based, sections & marking, generate, preview, publish, stats), flashcards |
| Monetisation | Packages, dynamic plans + subscriptions, feature flags, payments (refund / reconcile), ad placements & stats |
| Coins & rewards | Wallet ledger + adjustments, coin rules + versioned conversion, gift codes & campaigns, leaderboards, competitions & ranking config, referrals & coaching partners |
| Operations | Students (profile, wallet, attempts + violations, orders, block), notifications, support tickets, reports (KPIs, revenue, funnel, retention), CMS, settings, admins & roles, audit log |

Structure: `src/components/ResourcePage.tsx` is the config-driven CRUD used by most simple screens; complex screens live in `src/pages`.
