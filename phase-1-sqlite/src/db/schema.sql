-- LG-7 Freelance Gig Marketplace - Phase 1 (SQLite) Schema
-- Foreign keys MUST be enabled per connection: PRAGMA foreign_keys = ON;

-- 1. Users (admin, client, freelancer)
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL CHECK (length(trim(name)) >= 2),
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'client', 'freelancer')),
  bio TEXT DEFAULT '',
  hourly_rate REAL NOT NULL DEFAULT 0 CHECK (hourly_rate >= 0),
  avatar_path TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. Skills (master list)
CREATE TABLE IF NOT EXISTS skills (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE CHECK (length(trim(name)) >= 1),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 3. User Skills (Many-to-Many junction table: users <-> skills)
CREATE TABLE IF NOT EXISTS user_skills (
  user_id INTEGER NOT NULL,
  skill_id INTEGER NOT NULL,
  PRIMARY KEY (user_id, skill_id),
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  FOREIGN KEY (skill_id) REFERENCES skills (id) ON DELETE CASCADE
);

-- 4. Gigs (posted by clients)
CREATE TABLE IF NOT EXISTS gigs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER NOT NULL,
  title TEXT NOT NULL CHECK (length(trim(title)) >= 3),
  description TEXT NOT NULL CHECK (length(trim(description)) >= 10),
  budget REAL NOT NULL CHECK (budget > 0),
  deadline DATE,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'in_progress', 'completed', 'cancelled')),
  attachment_path TEXT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (client_id) REFERENCES users (id) ON DELETE RESTRICT
);

-- 5. Gig Skills (Many-to-Many junction table: gigs <-> skills)
CREATE TABLE IF NOT EXISTS gig_skills (
  gig_id INTEGER NOT NULL,
  skill_id INTEGER NOT NULL,
  PRIMARY KEY (gig_id, skill_id),
  FOREIGN KEY (gig_id) REFERENCES gigs (id) ON DELETE CASCADE,
  FOREIGN KEY (skill_id) REFERENCES skills (id) ON DELETE CASCADE
);

-- 6. Bids (proposals placed by freelancers on open gigs)
CREATE TABLE IF NOT EXISTS bids (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  gig_id INTEGER NOT NULL,
  freelancer_id INTEGER NOT NULL,
  amount REAL NOT NULL CHECK (amount > 0),
  delivery_days INTEGER NOT NULL CHECK (delivery_days > 0),
  proposal TEXT NOT NULL CHECK (length(trim(proposal)) >= 10),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'rejected', 'withdrawn')),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (gig_id, freelancer_id),
  FOREIGN KEY (gig_id) REFERENCES gigs (id) ON DELETE CASCADE,
  FOREIGN KEY (freelancer_id) REFERENCES users (id) ON DELETE RESTRICT
);

-- 7. Contracts (1-to-1 with accepted bid and gig; prevents multiple accepted bids per gig)
CREATE TABLE IF NOT EXISTS contracts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  gig_id INTEGER NOT NULL UNIQUE,
  bid_id INTEGER NOT NULL UNIQUE,
  client_id INTEGER NOT NULL,
  freelancer_id INTEGER NOT NULL,
  agreed_amount REAL NOT NULL CHECK (agreed_amount > 0),
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'completed', 'cancelled')),
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at DATETIME,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (gig_id) REFERENCES gigs (id) ON DELETE RESTRICT,
  FOREIGN KEY (bid_id) REFERENCES bids (id) ON DELETE RESTRICT,
  FOREIGN KEY (client_id) REFERENCES users (id) ON DELETE RESTRICT,
  FOREIGN KEY (freelancer_id) REFERENCES users (id) ON DELETE RESTRICT
);

-- 8. Milestones (payable deliverables inside a contract)
CREATE TABLE IF NOT EXISTS milestones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  contract_id INTEGER NOT NULL,
  title TEXT NOT NULL CHECK (length(trim(title)) >= 3),
  description TEXT DEFAULT '',
  amount REAL NOT NULL CHECK (amount > 0),
  due_date DATE,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'submitted', 'approved', 'rejected')),
  deliverable_path TEXT,
  submitted_at DATETIME,
  approved_at DATETIME,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (contract_id) REFERENCES contracts (id) ON DELETE CASCADE
);

-- 9. Reviews (ratings between client and freelancer after contract completion)
CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  contract_id INTEGER NOT NULL,
  reviewer_id INTEGER NOT NULL,
  reviewee_id INTEGER NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT DEFAULT '',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (contract_id, reviewer_id),
  CHECK (reviewer_id <> reviewee_id),
  FOREIGN KEY (contract_id) REFERENCES contracts (id) ON DELETE CASCADE,
  FOREIGN KEY (reviewer_id) REFERENCES users (id) ON DELETE RESTRICT,
  FOREIGN KEY (reviewee_id) REFERENCES users (id) ON DELETE RESTRICT
);

-- Helpful indexes for faster lookups and JOINs
CREATE INDEX IF NOT EXISTS idx_gigs_client_status ON gigs (client_id, status);
CREATE INDEX IF NOT EXISTS idx_bids_gig_id ON bids (gig_id);
CREATE INDEX IF NOT EXISTS idx_bids_freelancer_id ON bids (freelancer_id);
CREATE INDEX IF NOT EXISTS idx_contracts_client_id ON contracts (client_id);
CREATE INDEX IF NOT EXISTS idx_contracts_freelancer_id ON contracts (freelancer_id);
CREATE INDEX IF NOT EXISTS idx_milestones_contract_status ON milestones (contract_id, status);
CREATE INDEX IF NOT EXISTS idx_reviews_reviewee_id ON reviews (reviewee_id);
