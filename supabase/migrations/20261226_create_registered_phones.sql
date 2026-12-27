-- Migration: create registered_phones registry for server-side OTP eligibility checks
-- Run this in Supabase SQL Editor BEFORE deploying send-whatsapp-otp, send-sms-otp,
-- verify-sms-otp, and register-phone-index.
--
-- Purpose:
--   Ensures OTP codes can ONLY be sent to and verified for Mali (+223) phone numbers
--   that are already registered by an authenticated Bamada user.
--
-- Security model:
--   - RLS is enabled AND forced with NO public or authenticated policies.
--   - Only Edge Functions using `SUPABASE_SERVICE_ROLE_KEY` can read/write this table.
--   - `phone_hash` is SHA-256("reg:" + OTP_PEPPER + ":" + phone_e164).

CREATE TABLE IF NOT EXISTS public.registered_phones (
  phone_hash TEXT PRIMARY KEY CHECK (length(phone_hash) = 64),
  phone_e164 TEXT NOT NULL UNIQUE CHECK (phone_e164 ~ '^\+223[56789][0-9]{7}$'),
  firebase_uid TEXT NOT NULL CHECK (length(firebase_uid) >= 1 AND length(firebase_uid) <= 128),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_registered_phones_uid
  ON public.registered_phones (firebase_uid);

ALTER TABLE public.registered_phones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registered_phones FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.registered_phones FROM PUBLIC;
REVOKE ALL ON TABLE public.registered_phones FROM anon;
REVOKE ALL ON TABLE public.registered_phones FROM authenticated;
