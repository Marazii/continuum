-- Migration: Create referrals table and add referral columns to users table
-- File: db/migrations/0036_create_referrals.sql

CREATE TABLE referrals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  referee_id UUID REFERENCES users(id) ON DELETE SET NULL,
  code VARCHAR(16) NOT NULL UNIQUE,
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'claimed', 'credited')),
  referrer_credited BOOLEAN NOT NULL DEFAULT FALSE,
  referee_credited BOOLEAN NOT NULL DEFAULT FALSE,
  referrer_credit_amount_cents INTEGER NOT NULL DEFAULT 500,
  referee_credit_amount_cents INTEGER NOT NULL DEFAULT 500,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  claimed_at TIMESTAMPTZ,
  credited_at TIMESTAMPTZ
);

CREATE INDEX idx_referrals_code ON referrals(code);
CREATE INDEX idx_referrals_referrer_id ON referrals(referrer_id);
CREATE INDEX idx_referrals_referee_id ON referrals(referee_id);

ALTER TABLE users ADD COLUMN IF NOT EXISTS referral_credits_cents INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS referral_code VARCHAR(16) UNIQUE;