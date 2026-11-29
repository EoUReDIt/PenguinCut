# Subscription & Auth Database Schema (schema.md)

## 1. Supabase PostgreSQL table definitions

```sql
-- 1. User profile table (extends auth.users)
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  display_name TEXT,
  avatar_url TEXT,
  auth_provider TEXT DEFAULT 'email',
  created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc', NOW()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc', NOW()) NOT NULL
);

-- 2. Subscription table
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  tier TEXT NOT NULL DEFAULT 'free' CHECK (tier IN ('free', 'pro')),
  plan_type TEXT NOT NULL DEFAULT 'none' CHECK (plan_type IN ('none', 'monthly', 'yearly')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'past_due', 'canceled', 'expired')),
  current_period_start TIMESTAMPTZ DEFAULT TIMEZONE('utc', NOW()) NOT NULL,
  current_period_end TIMESTAMPTZ,
  billing_key TEXT, -- PortOne card billing key (for recurring billing)
  canceled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc', NOW()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc', NOW()) NOT NULL,
  CONSTRAINT unique_user_subscription UNIQUE (user_id)
);

-- 3. Payment transaction history table
CREATE TABLE IF NOT EXISTS public.payment_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  subscription_id UUID REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  merchant_uid TEXT NOT NULL UNIQUE, -- unique order number
  imp_uid TEXT,                      -- PortOne unique payment ID
  amount NUMERIC NOT NULL,           -- payment amount (2900 or 29000)
  plan_type TEXT NOT NULL CHECK (plan_type IN ('monthly', 'yearly')),
  pay_method TEXT NOT NULL,          -- 'card', 'kakaopay', etc.
  status TEXT NOT NULL CHECK (status IN ('paid', 'failed', 'refunded')),
  receipt_url TEXT,
  error_message TEXT,
  paid_at TIMESTAMPTZ DEFAULT TIMEZONE('utc', NOW()) NOT NULL
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_subscriptions_user_tier ON public.subscriptions(user_id, tier, current_period_end);
CREATE INDEX IF NOT EXISTS idx_payments_merchant_uid ON public.payment_transactions(merchant_uid);
```

## 2. Row Level Security (RLS) policies
- Users can read only their own profile and their own subscription (`auth.uid() = user_id`).
- Subscription creation and payment processing are updated through the Service Role API (serverless functions or API endpoints).
