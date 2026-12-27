-- Additive migration: distinguish OTP delivery channel ('sms' | 'whatsapp') in public.sms_otps
-- Run after 20261226_create_sms_otps.sql in Supabase SQL Editor.
-- Existing RLS (deny-by-default, FORCE ROW LEVEL SECURITY, service_role only) remains unchanged.

ALTER TABLE public.sms_otps
  ADD COLUMN IF NOT EXISTS channel TEXT NOT NULL DEFAULT 'sms'
  CHECK (channel IN ('sms', 'whatsapp'));

CREATE INDEX IF NOT EXISTS idx_sms_otps_phone_channel_created
  ON public.sms_otps (phone_e164, channel, created_at DESC);
