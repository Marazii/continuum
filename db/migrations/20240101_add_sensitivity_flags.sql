-- Migration: Add sensitivity scan results to lmef_profiles and profile_versions
-- Date: 20240101
-- Purpose: Store sensitivity classification results for LMEF profile elements

-- Add sensitivity_scan_results JSONB column and sensitivity_scanned_at timestamp to lmef_profiles
ALTER TABLE lmef_profiles
  ADD COLUMN IF NOT EXISTS sensitivity_scan_results JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS sensitivity_scanned_at TIMESTAMPTZ;

-- GIN index for fast querying/filtering on sensitivity_scan_results JSONB column
CREATE INDEX IF NOT EXISTS idx_lmef_profiles_sensitivity
  ON lmef_profiles USING GIN (sensitivity_scan_results);

-- Also extend profile_versions to capture sensitivity state at each version snapshot
ALTER TABLE profile_versions
  ADD COLUMN IF NOT EXISTS sensitivity_scan_results JSONB DEFAULT '[]'::jsonb;

-- GIN index on profile_versions sensitivity_scan_results for consistent query performance
CREATE INDEX IF NOT EXISTS idx_profile_versions_sensitivity
  ON profile_versions USING GIN (sensitivity_scan_results);