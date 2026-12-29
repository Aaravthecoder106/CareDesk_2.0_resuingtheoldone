-- 0014 — Allow both INR and USD orders inside public.razorpay_orders
ALTER TABLE public.razorpay_orders
  DROP CONSTRAINT IF EXISTS razorpay_orders_currency_check;

ALTER TABLE public.razorpay_orders
  ADD CONSTRAINT razorpay_orders_currency_check CHECK (currency IN ('INR', 'USD'));
