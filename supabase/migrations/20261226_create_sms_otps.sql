-- Migration: create sms_otps table for Orange SMS Mali (+223) server-side OTP verification
-- Run this in Supabase SQL Editor BEFORE deploying send-sms-otp and verify-sms-otp.
--
-- Security model:
--   - OTP codes are NEVER stored in plaintext (salted SHA-256 hash only).
--   - Row Level Security (RLS) is enabled AND forced with NO public policies.
--   - All privileges are revoked from `anon`, `authenticated`, and `PUBLIC`.
--   - Only server-side Edge Functions using `SUPABASE_SERVICE_ROLE_KEY` can access this table.

CREATE TABLE IF NOT EXISTS public.sms_otps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_e164 TEXT NOT NULL CHECK (phone_e164 ~ '^\+223[56789][0-9]{7}$'),
  code_hash TEXT NOT NULL CHECK (length(code_hash) = 64),
  salt TEXT NOT NULL CHECK (length(salt) >= 32),
  purpose TEXT NOT NULL DEFAULT 'verify_phone'
    CHECK (purpose IN ('verify_phone', 'signup', 'recovery')),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'verified', 'expired', 'locked', 'superseded')),
  attempts SMALLINT NOT NULL DEFAULT 0 CHECK (attempts >= 0 AND attempts <= 5),
  max_attempts SMALLINT NOT NULL DEFAULT 5 CHECK (max_attempts = 5),
  requester_ip_hash TEXT NOT NULL CHECK (length(requester_ip_hash) = 64),
  expires_at TIMESTAMPTZ NOT NULL,
  resend_available_at TIMESTAMPTZ NOT NULL,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT sms_otps_expiry_after_create CHECK (expires_at > created_at)
);

-- Fast lookups for active OTP verification and per-phone / per-IP rate limiting
CREATE INDEX IF NOT EXISTS idx_sms_otps_phone_created
  ON public.sms_otps (phone_e164, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sms_otps_ip_created
  ON public.sms_otps (requester_ip_hash, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sms_otps_phone_pending
  ON public.sms_otps (phone_e164, status, expires_at DESC)
  WHERE status = 'pending';

-- Strict deny-by-default RLS: zero public or client access
ALTER TABLE public.sms_otps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sms_otps FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.sms_otps FROM PUBLIC;
REVOKE ALL ON TABLE public.sms_otps FROM anon;
REVOKE ALL ON TABLE public.sms_otps FROM authenticated;

-- No SELECT/INSERT/UPDATE/DELETE policies are created for anon or authenticated roles.
-- Only service_role (Edge Functions server-side) bypasses RLS to manage OTP lifecycle.

-- Optional cleanup helper: schedule via pg_cron or invoke periodically as service_role
-- to remove OTP records older than 24 hours.
CREATE OR REPLACE FUNCTION public.cleanup_expired_sms_otps()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM public.sms_otps
  WHERE created_at < NOW() - INTERVAL '24 hours';
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_expired_sms_otps() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.cleanup_expired_sms_otps() FROM anon;
REVOKE ALL ON FUNCTION public.cleanup_expired_sms_otps() FROM authenticated;
