-- Appointment Management System schema (idempotent, applied on backend start-up)

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(255) NOT NULL UNIQUE,
  phone         VARCHAR(30),
  password_hash VARCHAR(255) NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- "active" is TRUE for pending/approved bookings and NULL once cancelled.
-- PostgreSQL treats NULLs as distinct in UNIQUE constraints, so the database
-- itself guarantees that one time slot can only hold one active booking
-- (prevents double booking even with many backend replicas).
CREATE TABLE IF NOT EXISTS appointments (
  id               SERIAL PRIMARY KEY,
  appointment_code VARCHAR(32) NOT NULL UNIQUE,
  user_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slot_date        VARCHAR(10) NOT NULL,
  slot_time        VARCHAR(5)  NOT NULL,
  reason           VARCHAR(500) NOT NULL,
  status           VARCHAR(20) NOT NULL DEFAULT 'pending',
  active           BOOLEAN DEFAULT TRUE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT appointments_status_check CHECK (status IN ('pending', 'approved', 'cancelled')),
  CONSTRAINT appointments_slot_unique UNIQUE (slot_date, slot_time, active)
);

CREATE INDEX IF NOT EXISTS idx_appointments_user ON appointments (user_id);
CREATE INDEX IF NOT EXISTS idx_appointments_slot_date ON appointments (slot_date);

-- Tokens invalidated by logout (shared by all backend replicas).
CREATE TABLE IF NOT EXISTS revoked_tokens (
  jti        VARCHAR(64) PRIMARY KEY,
  expires_at TIMESTAMPTZ NOT NULL
);
