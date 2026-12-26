# GigForge — LG-7 Freelance Gig Marketplace Frontend

Modern React + Vite + Tailwind CSS frontend connected to the **Phase 1 SQLite REST API** (`http://localhost:5000/api/v1`).

## Setup & Run Locally

### 1. Start the Phase 1 SQLite Backend
```powershell
cd ..\phase-1-sqlite
Copy-Item .env.example .env
# Set a random JWT_SECRET (and optional SEED_DEMO_PASSWORD) in phase-1-sqlite\.env
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
npm run seed
npm start
```

### 2. Start the Frontend
```powershell
cd ..\frontend
npm install
Copy-Item .env.example .env
npm run dev
```

Open **http://localhost:5173** in your browser.

### 3. Production Build
```powershell
npm run build
npm run preview
```

## Notes on Backend Support
- **Connected:** Auth (register client/freelancer, login, `/auth/me`, admin status), Skills CRUD, Freelancer `user_skills`, Gigs CRUD + search/filter/sort/pagination + attachment upload/download/delete, Bids CRUD + atomic accept/reject/withdraw, Contracts CRUD + progress + status transitions + files vault, Milestones CRUD + deliverable upload/download/link + approve/reject + auto-complete, Reviews CRUD + averages/star breakdown, and Monthly/Yearly/Projects/Admin Reports + streamed CSV exports.
- **Not exposed by Phase 1 SQLite backend:** Standalone Admin Users CRUD (`GET/POST/PUT/DELETE /users`) and profile editing (`PUT /users/me`) exist only in **Phase 2 MongoDB** (`phase-2-mongodb/`). Avatar upload and server-side persistent notifications are not implemented in either backend. Admin self-registration is intentionally blocked (`403`) by backend RBAC.
