# Launch checklist (Stage 13)

| Item | Status |
|---|---|
| Core engines tested (money, billing, matching, allocation, reminders, clearance, projection) | ✅ `npm test` |
| RLS isolation and integrity tested | ✅ `npm run test:db` |
| ≥ 90% auto-match on 300 simulated payments | ✅ `packages/demo/test/seed.test.ts` |
| Supabase project, migrations applied, auth with TOTP for director/head/bursar | ✅ tested live (invite → password → authenticator → app) |
| Booking form saves to Supabase; admin console shows bookings | ✅ tested live |
| Custom SMTP for Supabase Auth emails (free-tier limits) | ✅ Resend verified; sign-in emails from noreply@shulife.co.ke (18 Dec 2026) |
| Domain shulife.co.ke with HTTPS; www redirects | ✅ DNS at HostPinnacle (DirectAdmin zone) |
| First director and Shulife admin accounts | ✅ Shulife admin account; first school is created from /admin |
| Postgres-backed data source (load at startup, write-through) | ✅ `bash packages/db/scripts/pgtest.sh` |
| Read models fully in SQL (needed for more than one app instance) | ⬜ |
| Daraja sandbox end-to-end (C2B, STK success/failure, duplicates, reversals) | ⬜ needs keys |
| Ratiba API confirmed with Safaricom | ⬜ |
| WhatsApp templates approved by Meta; SMS sender ID approved | ⬜ |
| PDF receipts, statements and clearance lists | ✅ |
| Load test: 2,000 callbacks, no loss or duplicates | ✅ 12.3 s, p95 308 ms |
| Backups and restore drill | ⬜ Supabase free plan has no backups; upgrade to Pro (daily backups) before the first real school |
| Legal texts | ⏳ drafts published at /legal/ for lawyer review |
| ODPC registration (`{{ODPC_REG_NO}}`), Kiswahili review (`{{SW_REVIEW_DONE}}`) | ⬜ |
| Licensed photography replacing AI images (`{{PHOTO_SOURCE}}`) | ⬜ |
| Real prices, contacts and domain in `apps/web/src/lib/site.ts` | ✅ KSh 150/learner/term, support@shulife.co.ke, shulife.co.ke (phone and WhatsApp not set) |
| Demo school removed from production | ✅ `scripts/remove-demo.sql`, 18 Dec 2026 |
| Term close and rollover; family credit applied at invoicing | ✅ `/app/term/`, migration 0015 |
| Mobile app (Expo): dashboard, review queue, offline cash receipts with camera | ✅ type-checks and bundles for Android; not yet run on a device |
| Mobile: Supabase sign-in in the app, push notifications, signed APK (`eas build`) | ⬜ |
| Reminder job every 15 minutes, idempotent, dry run without keys | ✅ |

