-- Migration: create payments table for PayDunya Orange Money & manual cash payments
-- Run this in Supabase SQL Editor when deploying the Edge Functions.

CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ride_id UUID NOT NULL,
  monto NUMERIC(12, 2) NOT NULL CHECK (monto > 0 AND monto <= 500000),
  metodo TEXT NOT NULL CHECK (metodo IN ('especes', 'orange_money', 'moov_money', 'wave', 'bizum', 'carte', 'paypal')),
  estado TEXT NOT NULL DEFAULT 'en_attente' CHECK (estado IN ('en_attente', 'payé', 'échoué')),
  referencia_externa TEXT NOT NULL DEFAULT '',
  checkout_url TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payments_ride_id ON public.payments (ride_id);
CREATE INDEX IF NOT EXISTS idx_payments_referencia_externa ON public.payments (referencia_externa);

-- Enable Row Level Security (clients cannot forge 'payé'; webhook uses service role)
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

-- Passengers and assigned drivers can read payments for their own rides
CREATE POLICY "Participants can read ride payments"
  ON public.payments
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.rides r
      WHERE r.id = payments.ride_id
        AND (r.passenger_id = auth.uid() OR r.driver_id = auth.uid())
    )
  );

-- Enable Realtime updates on payments
ALTER PUBLICATION supabase_realtime ADD TABLE public.payments;
