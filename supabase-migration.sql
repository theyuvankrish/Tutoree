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

-- 3. Ensure students with historical payments (e.g. May/June entered before app creation)
--    have their joined_date set to at least their earliest recorded payment month
UPDATE students s
SET joined_date = LEAST(
  s.joined_date,
  make_date(earliest.yr, earliest.mo, 1)
)
FROM (
  SELECT student_id,
         (MIN(year * 12 + month - 1) / 12) AS yr,
         (MIN(year * 12 + month - 1) % 12) + 1 AS mo
  FROM fee_payments
  GROUP BY student_id
) AS earliest
WHERE s.id = earliest.student_id
  AND s.joined_date > make_date(earliest.yr, earliest.mo, 1);
