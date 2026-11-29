# Subscription & Auth Domain

## 1. Domain definition
This domain owns user authentication (Supabase Auth), membership plans (Free vs Pro), the payment gateway (PortOne V2), and the subscription lifecycle for the Reportist Research service.

---

## 2. Core DDD model

### A. Entities
- **`UserProfile`** (`id`: UUID, `email`: String, `auth_provider`: String, `created_at`: Timestamp)
  - Profile entity mapped 1:1 to a Supabase Auth user.
- **`Subscription`** (`id`: UUID, `user_id`: UUID, `tier`: 'free' | 'pro', `plan_type`: 'monthly' | 'yearly' | 'none', `status`: 'active' | 'canceled' | 'expired', `current_period_start`: Timestamp, `current_period_end`: Timestamp, `billing_key`: String?)
  - Root entity managing the user's membership, payment status, and subscription validity period.
- **`PaymentTransaction`** (`id`: UUID, `subscription_id`: UUID, `imp_uid`: String, `merchant_uid`: String, `amount`: Number, `pay_method`: String, `status`: 'paid' | 'failed' | 'refunded', `paid_at`: Timestamp)
  - Record of PortOne payment attempts and completed transactions.

### B. Value Objects
- **`PlanPricing`**: ₩2,900 monthly / ₩29,000 yearly (immutable pricing model).
- **`SubscriptionPeriod`**: start date (`start`) and end date (`end`); determines expiry (`isExpired()`).
- **`ReportAccessGuard`**: guard VO that checks whether a given report date is within 30 days of now.

### C. Domain Services
- **`SubscriptionBillingService`**: verifies PortOne payment-completion webhooks/responses and calculates/updates the expiry date.
- **`ReportAuthorizationPolicy`**: computes the allowed report dates and the default selected date based on the user tier (Free/Pro).
- **`CancellationPolicy`** (`decideCancellation`): decides, based on the latest payment date, between a refund (immediate expiry) or ending at the period's expiry. PortOne calls are made only on the server (`/api/billing/cancel`).

---

## 3. Core business invariants

1. **Access control for recent reports**:
   - Free users cannot open the full body of reports where `Report Date >= (Today - 30 days)`.
   - When a Free user enters the report viewer/catalog, the **default date** is always set automatically to "the most recent publication date older than 30 days".
2. **Guaranteed subscription period**:
   - Even if a user cancels a recurring subscription mid-way (`status = 'canceled'`), full Pro access is kept until the already-paid end date (`current_period_end`).
   - Once the end date has passed (`now() > current_period_end`) with no next payment, the user is automatically downgraded to the Free tier.
3. **Expiry extension formula**:
   - On a successful new/renewal payment:
     - If Pro time remains: `new expiry = existing current_period_end + (1 month for monthly | 1 year for yearly)`
     - If the previous Pro period has expired or this is a new subscription: `new expiry = payment time (now) + (1 month for monthly | 1 year for yearly)`
4. **Recurring payments limited to cards**:
   - Auto-renewal (recurring billing) is only possible by registering a credit/debit card (PortOne billing key); bank transfer and easy-pay one-off payments act as one-time passes (e.g. yearly).
5. **24-hour free trial for new sign-ups (Welcome Trial)**:
   - New users (within 24 hours of `created_at`) can view all the latest reports and SEC datapacks for 24 hours exactly like Pro, without paying.
   - When a non-logged-in user tries to access a recent report, instead of an immediate paywall they are first shown the "Log in in one second and start your 24-hour free trial" welcome funnel.
   - During the 24-hour trial, upsell prompts are minimized and a welcome badge with the remaining time is shown; after 24 hours the user switches to the regular Free tier and Pro upgrade prompts begin.
6. **Idempotency**:
   - Even if PortOne sends duplicate webhooks or the client retries, the period is never extended twice for the same `merchant_uid` / `payment_id`.
7. **Cancellation and prorated partial refunds (7-day withdrawal & per-day deduction)**:
   - If the user cancels **within 7 days** of the latest payment (`status = 'paid'`), the fee for the days used (minimum 1 day) is deducted and the remainder is **partially refunded** via PortOne's partial-cancel API.
   - When a partial refund is executed, the subscription expires immediately (`status = 'expired'`, `tier = 'free'`) and the payment record is updated to `partial_refunded` (`refunded` if the full amount).
   - Cancelling **after 7 days** only stops auto-renewal: the PortOne billing key is deleted and the status becomes `status = 'canceled'`, but Pro is kept until `current_period_end` (invariant 2).
   - All payment verification (`POST /api/billing/confirm`) and cancellation/refunds (`POST /api/billing/cancel`) are **performed only on the server**; the client never approves payments, issues refunds, or modifies the DB directly.
   - The PortOne API secret (`PORTONE_API_SECRET`) is used only on the server.
