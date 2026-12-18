# திருக்குறள் · Thirukkural Digital Reading Companion

> **One Kural. Every Day. Read Together. Grow Together.**

A peaceful, traditional **Oolaichuvadi (ஓலைச்சுவடி)** digital reading companion for reading all 1,330 Thirukkural couplets one day at a time — individually or inside private reading circles with family and loved ones.

---

## Key Features

- **Oolaichuvadi Theme** — Consistent palm-leaf manuscript design (`#E9D9B5`, `#F3E8CE`, `#E2D0A8`, `#382719`, `#70573A`, `#A98B5E`, `#80552E`, `#49321F`) with **Noto Serif Tamil** (couplets) and **Noto Sans Tamil** (commentaries & UI).
- **Classical Commentaries Only** — Strictly restricted to **பரிமேலழகர் உரை (Parimelazhagar Urai)** (Tamil Wikisource, CC BY-SA 4.0 with attribution & share-alike) and **மணக்குடவர் உரை (Manakkudavar Urai)** (Project Madurai `pm0650.pdf`, retaining original header page & verifying reuse terms before extraction). Unimported content is explicitly marked as pending import — never fabricated or paraphrased.
- **Simple Secure Auth** — Username & password only, **Argon2id** hashing, opaque server-side sessions hashed with SHA-256, HTTP-only cookies, CSRF origin verification, and rate limiting.
- **Sequential Daily Journey** — Day 1 → Kural 1 through Day 1,330 → Kural 1330, backend-controlled in `Asia/Kolkata` (default timezone), explicit **Mark as Read** required, ends cleanly after Kural 1330.
- **Personal Streaks & Missed Recovery** — On-time completion builds streaks; multiple completions on the same day count as 1 streak day; missed readings stay pending and can be recovered without restoring a broken streak or altering today's assignment.
- **Private Reading Circles (Option B)** — Up to 10 active members per circle, hashed single-display invite codes with expiry/revocation/maxUses, independent circle journeys starting at Kural 1, deterministic daily member snapshots (`circle_daily_member_snapshots`) so joins/leaves never alter historical progress or streaks, independent group streak, and gentle pending summaries.
- **Library** — All 3 sections (`அறத்துப்பால்`, `பொருட்பால்`, `காமத்துப்பால்`), 133 classical chapters, search by Kural number (1–1330), prev/next navigation. Browsing never marks a Kural as completed.

---

## Project Structure

```
thirukkural/
├── docker-compose.yml       # Local PostgreSQL 16
├── package.json             # Root orchestration scripts
├── backend/                 # Express + TypeScript + Prisma + PostgreSQL API
│   ├── prisma/schema.prisma
│   ├── prisma/seed.ts       # Seeds 3 sections, 133 chapters, 1,330 slots
│   ├── data/authorised-import.template.json
│   ├── src/content/         # Catalog, validator, authorised import CLI
│   ├── src/lib/             # Timezone dates, Argon2id/crypto, streak logic
│   ├── src/middleware/      # Auth, CSRF, rate limit, Zod validation, errors
│   ├── src/services/        # Auth, Kural, Reading, Circle services
│   ├── src/routes/          # REST API routers
│   ├── tests/               # Vitest unit + API integration test suites
│   ├── Dockerfile
│   └── railway.json
└── frontend/                # Next.js 15 + React 19 + Tailwind CSS 4
    ├── src/app/             # Home, Login, Register, Library, Together, Streak, History, Profile
    ├── src/components/oolaichuvadi/
    ├── src/lib/             # API client, auth context, date formatters
    ├── tests/               # Vitest + React Testing Library tests
    └── vercel.json
```

---

## Local Setup

1. **Start PostgreSQL** (requires Docker Desktop):
   ```bash
   docker compose up -d
   ```

2. **Configure environment variables**:
   ```bash
   cp backend/.env.example backend/.env
   cp frontend/.env.example frontend/.env.local
   ```

3. **Install dependencies**:
   ```bash
   npm --prefix backend install
   npm --prefix frontend install
   ```

4. **Generate Prisma client, run migrations, and seed structural catalog**:
   ```bash
   npm run db:generate
   npm --prefix backend run db:migrate:deploy
   npm run db:seed
   ```

5. **Import and verify content**:
   ```bash
   npm run content:import
   npm run content:verify
   ```

6. **Run development servers**:
   ```bash
   npm run dev:backend   # http://localhost:4000
   npm run dev:frontend  # http://localhost:3000
   ```

---

## Content and language

The structural seed creates 3 sections, 133 chapters, 1,330 Kural slots and two commentary slots per Kural. Run the import after the seed. The import commands preserve existing records and refuse conflicting content.

```bash
npm run content:import
npm run content:verify
```

The combined import runs `import:kurals` and `import:parimelazhagar` in the backend. Source snapshots, licenses and attribution details are documented in [backend/data/README.md](backend/data/README.md). Parimelazhagar commentary is distributed under CC BY-SA 4.0. Source links and attribution appear with the commentary.

Manakkudavar remains pending authorization. After obtaining permission covering online distribution, prepare a JSON permission document with `grantedBy`, `reference`, `scope` and `date` strings, a JSON array of `{number, textTa}` records, and the original Project Madurai header file. Then run

```bash
npm --prefix backend run import:manakkudavar -- --authorised --permission path/to/permission.json --data path/to/records.json --header path/to/original-header
```

The importer retains the header and permission details in the import log. The standard verification report expects all Manakkudavar slots to remain pending until that import takes place.

The interface supports Tamil, English and Tanglish. Tamil is the default. The language selector saves the preference to the account or local storage for guests. Original literary text remains in Tamil in every mode. Edit `frontend/src/i18n/messages.tsv` and run `npm --prefix frontend run i18n:generate` to regenerate the typed dictionary.

---

## Testing

```bash
npm test
```

Runs:
- **Backend (`vitest`)**: Date/timezone boundary tests (midnight IST), pure personal & group streak tests, content completeness validator tests (1,330 Kurals, duplicates, missing commentaries, 3rd author rejection), and end-to-end Express + HTTP cookie API tests covering all 9 individual reading scenarios and all 14 private reading circle scenarios (auth, Argon2id, expired/revoked invites, duplicate membership, Option B shared journey, member isolation, group streak independence, deterministic snapshots on join/leave, owner-only permissions, Day 1330 completion).
- **Frontend (`vitest` + React Testing Library)**: Oolaichuvadi component tests (`KuralVerse`, `CommentarySection`, `ReadingProgress`, `StreakCalendar`, `DailyReadingCard`, date helpers).

---

## Deployment

- **Backend + PostgreSQL (Railway)**: Connect `backend/` directory using the provided `Dockerfile` and `railway.json`. Attach a Railway PostgreSQL plugin and set `DATABASE_URL`, `CORS_ORIGINS`, `NODE_ENV=production`, `COOKIE_SECURE=true`, `DEFAULT_TIMEZONE=Asia/Kolkata`.
- **Frontend (Vercel)**: Connect `frontend/` directory using `vercel.json`. Set `API_PROXY_TARGET` to your Railway backend URL so `/api/*` requests stay same-origin for secure HTTP-only session cookies.
