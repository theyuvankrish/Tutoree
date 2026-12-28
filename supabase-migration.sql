-- ============================================
-- Tutoree — Database Migration
-- Features: Student Joining Dates & Fee Carry-Forward
-- Run this script in your Supabase SQL Editor
-- ============================================

-- 1. Add joined_date column to students and backfill from created_at
ALTER TABLE students
  ADD COLUMN IF NOT EXISTS joined_date DATE;

UPDATE students
  SET joined_date = COALESCE((created_at AT TIME ZONE 'Asia/Kolkata')::date, CURRENT_DATE)
  WHERE joined_date IS NULL;

ALTER TABLE students
  ALTER COLUMN joined_date SET DEFAULT CURRENT_DATE,
  ALTER COLUMN joined_date SET NOT NULL;

-- 2. Add carry-forward tracking columns to fee_payments
ALTER TABLE fee_payments
  ADD COLUMN IF NOT EXISTS is_carried_forward BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS carried_forward_amount INTEGER NOT NULL DEFAULT 0;
