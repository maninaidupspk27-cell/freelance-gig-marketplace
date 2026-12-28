# LG-7 – Freelance Gig Marketplace

A backend college group project built in two phases:
- **Phase 1 (`phase-1-sqlite/`):** Node.js, Express.js, SQLite, JWT Auth, RBAC, `fs.promises`, and Node.js CSV streams.
- **Phase 2 (`phase-2-mongodb/`):** Node.js, Express.js, MongoDB, and Mongoose (complete CRUD, `.populate()`, search/filtering/sorting/pagination, JWT auth, RBAC, and NoSQL injection protection).

---

## Project Progress

| Phase | Module | Status |
| :--- | :--- | :--- |
| Phase 1 | Module 1: Express Foundation, Config, Error Handling & Health Check | Complete |
| Phase 1 | Module 2: SQLite Schema, Seeding, JWT Auth & RBAC | Complete |
| Phase 1 | Module 3: Gigs & Skills Management (`user_skills`, `gig_skills`, search/filter/pagination) | Complete |
| Phase 1 | Module 4: Bids & Safe Bid Acceptance (atomic contract creation transaction) | Complete |
| Phase 1 | Module 5: Contracts & Milestones (progress tracking, approvals, auto-completion) | Complete |
| Phase 1 | Module 6: Reviews & Ratings (1–5 stars, averages, breakdown, pagination) | Complete |
| Phase 1 | Module 7: File Handling (`fs.promises`) & Monthly Reports (CSV streams) | Complete (`v1-sqlite`) |
| Phase 2 | Module 8: MongoDB/Mongoose Setup, 7 Schemas, Validation, JWT Auth & RBAC | Complete |
| Phase 2 | Module 9: Complete CRUD for All 7 Resources with `.populate()` & Safe Bid Acceptance | Complete |
| Phase 2 | Module 10: Search, Filtering, Sorting, Pagination, Security & Postman Suite | Complete |

---

## Team Members and Individual Contributions

| Student | Contribution |
| :--- | :--- |
| Siva | Phase 1 – SQLite backend middleware development, authentication checks, role-based access control, and API route protection. |
| Nikhil | SQLite database design, table creation, and database operations. |
| Nuthan | User registration, login, JWT authentication, and backend security. |
| Ayyappa | Gigs, skills, bidding, and bid acceptance functionality. |
| [Aravindh (@cris-pat-37)](https://github.com/cris-pat-37) | Phase 1, Modules 5–7: [contracts](phase-1-sqlite/src/controllers/contract.controller.js), [milestones](phase-1-sqlite/src/controllers/milestone.controller.js), [reviews](phase-1-sqlite/src/controllers/review.controller.js), [file handling](phase-1-sqlite/src/controllers/file.controller.js), and [reports](phase-1-sqlite/src/controllers/report.controller.js). |
| Manikanta | Phase 2 MongoDB implementation, Phase 3 frontend development, API integration, testing, and GitHub coordination. |

---

## Phase 1 Setup (`phase-1-sqlite/`)

### 1. Install dependencies
```powershell
cd phase-1-sqlite
npm install
```

### 2. Configure environment variables
Copy `.env.example` to `.env` inside `phase-1-sqlite/`:
```powershell
Copy-Item .env.example .env
```

Generate a strong local `JWT_SECRET` and paste it into `phase-1-sqlite/.env`:
```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

> **Security Note:** Never commit `.env`, passwords, JWT secrets, or `.db` files to GitHub. All of them are ignored by `.gitignore`.

### 3. Seed sample data (optional)
```powershell
npm run seed
```
This creates the SQLite database file (`data/marketplace.db`), applies `src/db/schema.sql`, and inserts sample data from `src/db/seed.sql` (idempotent — safe to run repeatedly).
- Sample accounts in `seed.sql` use randomized bcrypt hashes (no plaintext passwords are stored in the repository).
- To log into `@lg7.local` demo accounts locally, set `SEED_DEMO_PASSWORD` (8+ characters) in your local `.env` before running `npm run seed`, or register a fresh account using `POST /api/v1/auth/register`.

### 4. Start the server
```powershell
npm start      # Production-style run
npm run dev    # Auto-restart on changes (nodemon)
```

### 5. Run automated tests
```powershell
npm test
```

---

## Database Schema (Phase 1 – SQLite)

Foreign key enforcement (`PRAGMA foreign_keys = ON`) is enabled on every connection in `src/config/database.js`.

| Table | Purpose |
| :--- | :--- |
| `users` | Accounts (`admin`, `client`, `freelancer`) with `bcryptjs` password hashes |
| `skills` | Master list of freelance skills |
| `user_skills` | Many-to-many link between `users` and `skills` |
| `gigs` | Jobs posted by clients |
| `gig_skills` | Many-to-many link between `gigs` and `skills` |
| `bids` | Freelancer proposals (unique per `(gig_id, freelancer_id)`) |
| `contracts` | 1-to-1 with accepted `bid_id` and `gig_id` (prevents multiple accepted bids per gig) |
| `milestones` | Deliverable steps inside a contract (`approved_at` powers CSV earnings reports) |
| `reviews` | Ratings `1–5` after contract completion (unique per `(contract_id, reviewer_id)`) |

---

## API Endpoints (Implemented So Far)

Base URL: `http://localhost:5000/api/v1`

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | API welcome message |
| `GET` | `/api/v1/health` | Public | Server health and uptime info |
| `POST` | `/api/v1/auth/register` | Public | Register a `client` or `freelancer` (`admin` blocked). Returns JWT + safe user object. |
| `POST` | `/api/v1/auth/login` | Public | Authenticate email/password using `bcryptjs`. Returns JWT + safe user object. |
| `GET` | `/api/v1/auth/me` | Authenticated | Return current user profile and linked skills (via SQL `INNER JOIN`). |
| `GET` | `/api/v1/auth/admin/status` | Admin only | Verify RBAC and return platform table counts. |
| `GET` | `/api/v1/skills` | Public | List all skills (supports `?search=`). |
| `GET` | `/api/v1/skills/:id` | Public | View a skill with freelancer and gig counts. |
| `POST` | `/api/v1/skills` | Admin only | Create a new skill. |
| `PUT` | `/api/v1/skills/:id` | Admin only | Rename an existing skill. |
| `DELETE` | `/api/v1/skills/:id` | Admin only | Delete a skill. |
| `GET` | `/api/v1/users/me/skills` | Freelancer only | View own skills from `user_skills`. |
| `POST` | `/api/v1/users/me/skills` | Freelancer only | Add one or more skills (`skill_ids`) to own profile. |
| `PUT` | `/api/v1/users/me/skills` | Freelancer only | Replace all skills on own profile inside a transaction. |
| `DELETE` | `/api/v1/users/me/skills/:skillId` | Freelancer only | Remove a skill from own profile. |
| `GET` | `/api/v1/gigs` | Public | List gigs with skills, client name, bid count, pagination, search, filter, and sort. |
| `GET` | `/api/v1/gigs/:id` | Public | View full details of a single gig. |
| `POST` | `/api/v1/gigs` | Client only | Create a gig with optional `skill_ids` (transactional). |
| `PUT` | `/api/v1/gigs/:id` | Owner Client / Admin | Update open gig fields and/or replace `skill_ids`. |
| `PATCH` | `/api/v1/gigs/:id/cancel` | Owner Client / Admin | Cancel an open gig and reject pending bids. |
| `DELETE` | `/api/v1/gigs/:id` | Owner Client / Admin | Delete a gig that has no contract (`409` if contracted). |
| `POST` | `/api/v1/gigs/:id/skills` | Owner Client / Admin | Add required skills to a gig (`gig_skills`). |
| `PUT` | `/api/v1/gigs/:id/skills` | Owner Client / Admin | Replace required skills for a gig (`gig_skills`). |
| `DELETE` | `/api/v1/gigs/:id/skills/:skillId` | Owner Client / Admin | Remove a required skill from a gig. |
| `POST` | `/api/v1/gigs/:gigId/bids` | Freelancer only | Submit a bid on an `open`, non-contracted gig. |
| `GET` | `/api/v1/gigs/:gigId/bids` | Owner Client / Admin | View bids for a gig with freelancer details & avg rating (`?status=`). |
| `GET` | `/api/v1/bids/my` | Freelancer only | List own submitted bids (`?status=`). |
| `GET` | `/api/v1/bids` | Admin only | List all bids (`?status=&gigId=`). |
| `GET` | `/api/v1/bids/:id` | Freelancer / Gig Owner / Admin | View single bid details. |
| `PUT` | `/api/v1/bids/:id` | Owner Freelancer | Update own `pending` bid (`amount`, `delivery_days`, `proposal`). |
| `PATCH` | `/api/v1/bids/:id/withdraw` | Owner Freelancer | Withdraw own `pending` bid (`status` → `withdrawn`). |
| `DELETE` | `/api/v1/bids/:id` | Owner Freelancer / Admin | Delete a non-accepted bid (`409` if linked to a contract). |
| `PATCH` | `/api/v1/bids/:id/accept` | Gig Owner Client | Atomically accept bid, lock gig (`in_progress`), reject competing bids, and create contract. |
| `PATCH` | `/api/v1/bids/:id/reject` | Gig Owner Client | Reject a single `pending` bid. |
| `GET` | `/api/v1/contracts` | Authenticated | Admin sees all; client/freelancer see own contracts with milestone progress (`?status=`). |
| `GET` | `/api/v1/contracts/:id` | Party / Admin | View contract details, progress summary, and milestones list. |
| `POST` | `/api/v1/contracts` | Admin only | Create contract from a pending bid (transactional; clients normally use `accept` bid). |
| `PUT` | `/api/v1/contracts/:id` | Owner Client / Admin | Update `agreed_amount` on an `active` contract (cannot drop below allocated milestones). |
| `PATCH` | `/api/v1/contracts/:id/status` | Owner Client / Admin | Transition `active` → `completed` or `cancelled` with safety checks. |
| `DELETE` | `/api/v1/contracts/:id` | Admin only | Delete non-completed contract without approved milestones (reopens gig & bid). |
| `GET` | `/api/v1/contracts/:contractId/milestones` | Party / Admin | List contract milestones with summary (`?status=`). |
| `POST` | `/api/v1/contracts/:contractId/milestones` | Owner Client / Admin | Create milestone (total cannot exceed `agreed_amount`). |
| `GET` | `/api/v1/milestones/:id` | Party / Admin | View a single milestone. |
| `PUT` | `/api/v1/milestones/:id` | Owner Client / Admin | Update a `pending` or `rejected` milestone. |
| `DELETE` | `/api/v1/milestones/:id` | Owner Client / Admin | Delete a `pending` or `rejected` milestone. |
| `POST` | `/api/v1/milestones/:id/submit` | Assigned Freelancer | Submit deliverable reference (`deliverable_path`). |
| `PATCH` | `/api/v1/milestones/:id/approve` | Owner Client / Admin | Approve submitted milestone; auto-completes contract & gig when all are approved. |
| `PATCH` | `/api/v1/milestones/:id/reject` | Owner Client / Admin | Reject submitted milestone so freelancer can resubmit. |
| `POST` | `/api/v1/contracts/:contractId/reviews` | Contract Participant | Submit a 1–5 star review & feedback for the other party after contract completion. |
| `GET` | `/api/v1/contracts/:contractId/reviews` | Party / Admin | View reviews submitted for a specific contract. |
| `GET` | `/api/v1/users/:userId/reviews` | Public | List reviews received by a client or freelancer with average rating, breakdown, filters, sort, and pagination. |
| `GET` | `/api/v1/reviews` | Public | List all reviews (`?revieweeId=&reviewerId=&contractId=&rating=&minRating=&maxRating=&sort=&page=&limit=`). |
| `GET` | `/api/v1/reviews/:id` | Public | View details of a single review. |
| `PUT` | `/api/v1/reviews/:id` | Reviewer Owner / Admin | Update own review rating and/or comment (returns refreshed rating summary). |
| `DELETE` | `/api/v1/reviews/:id` | Reviewer Owner / Admin | Delete own review (returns refreshed rating summary). |
| `POST` | `/api/v1/milestones/:id/deliverable` | Assigned Freelancer | Upload milestone deliverable (`multipart/form-data`, field `file`, max 5 MB). |
| `GET` | `/api/v1/milestones/:id/deliverable` | Party / Admin | Stream-download milestone deliverable safely (`nosniff`, path-traversal protected). |
| `DELETE` | `/api/v1/milestones/:id/deliverable` | Assigned Freelancer / Admin | Delete unapproved deliverable from disk via `fs.promises`. |
| `GET` | `/api/v1/contracts/:contractId/files` | Party / Admin | List deliverable file metadata for a contract (never exposes server disk paths). |
| `POST` | `/api/v1/gigs/:id/attachment` | Owner Client / Admin | Upload gig brief/reference file (`multipart/form-data`, field `file`, max 5 MB). |
| `GET` | `/api/v1/gigs/:id/attachment` | Authenticated | Stream-download gig attachment safely. |
| `DELETE` | `/api/v1/gigs/:id/attachment` | Owner Client / Admin | Delete gig attachment from disk via `fs.promises`. |
| `GET` | `/api/v1/reports/earnings/monthly` | Freelancer / Admin | Monthly approved milestone earnings (`?year=&month=&format=json|csv`, streamed CSV). |
| `GET` | `/api/v1/reports/earnings/summary` | Freelancer / Admin | Yearly earnings grouped by month (`?year=`). |
| `GET` | `/api/v1/reports/projects/monthly` | Client / Freelancer / Admin | Monthly contracts & projects report (`?year=&month=&format=json|csv`). |
| `GET` | `/api/v1/reports/admin/overview` | Admin only | Platform monthly overview & top freelancers (`?year=&month=&format=json|csv`). |

### Gig List Query Parameters (`GET /api/v1/gigs`)
| Param | Example | Notes |
| :--- | :--- | :--- |
| `search` | `?search=REST` | Matches gig `title` or `description` (parameterized `LIKE`) |
| `status` | `?status=open` | `open`, `in_progress`, `completed`, `cancelled` |
| `minBudget` / `maxBudget` | `?minBudget=500&maxBudget=1500` | Positive numbers; `minBudget <= maxBudget` |
| `skill` / `skillId` | `?skill=Node.js` or `?skillId=1` | Filters using `EXISTS` on `gig_skills` (no duplicate rows) |
| `clientId` | `?clientId=2` | Filter gigs posted by a specific client |
| `sort` | `?sort=budget_asc` | Allowlist: `newest`, `oldest`, `budget_asc`, `budget_desc`, `deadline_asc` |
| `page` / `limit` | `?page=1&limit=10` | Positive integers; `limit` max is `50` |

### Postman Collection
Import `phase-1-sqlite/postman/LG7-Phase1.postman_collection.json` into Postman. After calling **Login** or **Create Gig**, collection variables (`token`, `gigId`) are updated automatically for follow-up requests.

### Protected Request Header
```text
Authorization: Bearer <your_jwt_token>
```

---

## Example Requests

### Register
```json
POST /api/v1/auth/register
{
  "name": "Asha Client",
  "email": "asha@example.com",
  "password": "Password123",
  "role": "client",
  "bio": "Hiring Node.js developers"
}
```

### Login
```json
POST /api/v1/auth/login
{
  "email": "asha@example.com",
  "password": "Password123"
}
```

### Password Rules
- 8 to 72 characters
- Must include at least one letter and one number
- Hashed with `bcryptjs` (salt rounds: 10); `password_hash` is never returned by any endpoint.

---

## Security Practices
- Parameterized SQL queries (`?`) on every database query to prevent SQL injection.
- `BEGIN IMMEDIATE` transaction helper (`runInTransaction`) to prevent race conditions during multi-step writes.
- Strong `JWT_SECRET` enforced on server startup (placeholder/empty values rejected).
- Centralized error handler hides internal stack traces in production and maps SQLite/JWT errors to proper HTTP status codes (`400`, `401`, `403`, `404`, `409`, `500`).

---

## Phase 2 Setup (`phase-2-mongodb/`)

Phase 2 implements the same **7 core resources** using **MongoDB** and **Mongoose** (`ObjectId` references, `.populate()`, schema validation, unique indexes, search/filtering/sorting/pagination, JWT auth, RBAC, and NoSQL injection protection) inside a separate folder so Phase 1 stays completely untouched.

### 1. Install dependencies
```powershell
cd phase-2-mongodb
npm install
```

### 2. Configure environment variables
Copy `.env.example` to `.env` inside `phase-2-mongodb/`:
```powershell
Copy-Item .env.example .env
```
Set your local or MongoDB Atlas `MONGODB_URI` and a strong random `JWT_SECRET` (never commit `.env`):
```powershell
MONGODB_URI=mongodb://127.0.0.1:27017/lg7_freelance_marketplace
JWT_SECRET=<generated_random_hex>
PORT=5001
```

### 3. Seed sample data (optional)
```powershell
npm run seed
```
Optionally set `SEED_DEMO_PASSWORD` (8+ chars) in your local `.env` before running `npm run seed` to log into `@lg7.local` demo accounts.

### 4. Start the server
```powershell
npm start      # Production-style run on http://localhost:5001
npm run dev    # Auto-restart on changes (nodemon)
```

### 5. Run automated tests
```powershell
npm test
```
Uses `mongodb-memory-server` to run all tests (Modules 8, 9, and 10) against a real in-memory MongoDB engine without requiring a separate MongoDB server installation.

---

## Mongoose Models & Relationships (Phase 2)

| Model | Key Validations & Indexes | References (`.populate()`) |
| :--- | :--- | :--- |
| `User` | Unique `email`, `passwordHash` (`select: false`), `role` enum, `hourlyRate >= 0` | `skills` → `[Skill]` |
| `Skill` | Case-insensitive unique index via `nameNormalized` | Referenced by `User` & `Gig` |
| `Gig` | `budget > 0`, `status` enum, text index on `title`/`description` | `client` → `User`, `skills` → `[Skill]` |
| `Bid` | Positive `amount` & integer `deliveryDays`, unique `(gig, freelancer)` | `gig` → `Gig`, `freelancer` → `User` |
| `Contract` | Unique `gig` & unique `bid` (blocks multiple accepted bids per gig) | `gig`, `bid`, `client`, `freelancer` |
| `Milestone` | Positive `amount`, `status` enum (`pending`/`submitted`/`approved`/`rejected`) | `contract` → `Contract` |
| `Review` | Integer `rating` (`1–5`), unique `(contract, reviewer)`, blocks self-reviews | `contract`, `reviewer`, `reviewee` |

---

## Phase 2 API Endpoints

Base URL: `http://localhost:5001/api/v1`

| Resource | Endpoints | Highlights |
| :--- | :--- | :--- |
| Health | `GET /health` | Reports live MongoDB connection state |
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `GET /auth/admin/status` | Bcrypt hashing, JWT verification, RBAC |
| Users | `GET /users`, `GET /users/:id`, `POST /users`, `PUT /users/me`, `PUT /users/:id`, `DELETE /users/:id`, `GET/POST/PUT/DELETE /users/me/skills` | Directory search/filter/sort/paginate, privacy projection, populated skills & rating summary |
| Skills | `GET /skills`, `GET /skills/:id`, `POST /skills`, `PUT /skills/:id`, `DELETE /skills/:id` | Admin write, automatic `$pull` cleanup from users & gigs on delete |
| Gigs | `GET /gigs`, `GET /gigs/:id`, `POST /gigs`, `PUT /gigs/:id`, `PATCH /gigs/:id/cancel`, `DELETE /gigs/:id` | `?search=&status=&minBudget=&maxBudget=&skill=&skillId=&clientId=&sort=&page=&limit=` |
| Bids | `POST/GET /gigs/:gigId/bids`, `GET /bids/my`, `GET /bids`, `GET/PUT/DELETE /bids/:id`, `PATCH /bids/:id/withdraw`, `PATCH /bids/:id/accept`, `PATCH /bids/:id/reject` | Atomic conditional locks + unique indexes + transaction support |
| Contracts | `GET/POST /contracts`, `GET/PUT/DELETE /contracts/:id`, `PATCH /contracts/:id/status` | Computed milestone progress via MongoDB Aggregation Pipeline |
| Milestones | `GET/POST /contracts/:contractId/milestones`, `GET/PUT/DELETE /milestones/:id`, `POST /milestones/:id/submit`, `PATCH /milestones/:id/approve`, `PATCH /milestones/:id/reject` | Budget cap checks & auto-completes contract/gig on final approval |
| Reviews | `GET/POST /contracts/:contractId/reviews`, `GET /users/:userId/reviews`, `GET /reviews`, `GET/PUT/DELETE /reviews/:id` | Two-way reviews after completion + aggregation average & star breakdown |

### Phase 2 Postman Collection
Import `phase-2-mongodb/postman/LG7-Phase2.postman_collection.json` into Postman. Collection variables (`token`, `userId`, `skillId`, `gigId`, `bidId`, `contractId`, `milestoneId`, `reviewId`) update automatically as you run requests.

### Phase 2 Security Hardening
- Custom `blockNoSqlInjection` middleware rejects keys containing `$` or `.` across `req.body`, `req.query`, and `req.params` (blocking `$ne`, `$gt`, `status[$ne]`, etc.).
- Regex-escaping (`escapeRegex`) prevents ReDoS/broken regex errors on search parameters.
- `passwordHash` and `nameNormalized` are stripped from both queries (`select: false`) and JSON serialization.
- `X-Powered-By` header disabled; `sort` parameters strictly allowlisted; centralized error handler maps Mongoose `ValidationError` (`400`), `CastError` (`400`), duplicate key `E11000` (`409`), and JWT errors (`401`).
