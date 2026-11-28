# Subscription & Auth Feature Specifications (feature.md)

UI copy in the product is Korean; quoted copy below is given in Korean with an English translation.

## 1. Member authentication (Supabase Auth)
- **Google sign-in**: one-click login with a Google account.
- **Email magic link / OTP**: email-verified login.
- **Profile sync**: on successful login, `user_profiles` is created/updated automatically and a default Free subscription is assigned.

---

## 2. Plans and membership benefits

| | Not logged in / regular Free | 24-hour Welcome Trial (sign-up day) | Pro membership (₩2,900/month / ₩29,000/year) |
| :--- | :--- | :--- | :--- |
| **13-guru AI valuation** | Full access (older than 1 month) | **Full access, including the latest real-time reports** | **Unlimited access, including the latest real-time reports** |
| **SEC filing datapack** | Full access to the past archive | **Full access to the latest filing analysis** | **Full access to the latest filing analysis** |
| **Real-time screener** | Available | Available | Available |
| **Default report date** | **Latest publication date from 1 month ago (past)** | **Most recent (today/latest) publication date** | **Most recent (today/latest) publication date** |
| **Reports from the last month** | **Locked (prompt to log in/upgrade)** | **Unrestricted full access for 24 hours** | **Unrestricted real-time full access** |
| **Status display** | Normal state / login button | `24H TRIAL (N hours left)` | `PRO MEMBER` badge |

---

## 3. Use cases: report date selection and permission control

### UC-1: A non-logged-in user clicks a recent report / locked content
1. A non-logged-in user clicks a recent report date or a locked card in the catalog or stock detail page.
2. Instead of a paywall modal, the **"Log in and view free for 24 hours" welcome modal** opens.
   - Copy: "회원가입 시 24시간 동안 모든 최신 13인 거장 AI 리서치 보고서를 무료로 열람하실 수 있어요." ("Sign up and read every latest 13-guru AI research report free for 24 hours.")
   - Button: `Google로 계속하기` ("Continue with Google" — prompts quick login)
   - Button 2: `과거 무료 보고서 먼저 둘러보기` ("Browse past free reports first" — closes)

### UC-2: 24-hour free trial for a newly signed-up user
1. For 24 hours from sign-up (`created_at`), `isWelcomeTrialActive = true`.
2. The header and the top of reports show a `🎁 24시간 무료 체험 중` ("24-hour free trial active") badge and the remaining time (e.g. "18시간 남음" — "18 hours left").
3. The latest reports and the last month's reports open immediately without locks, and the default date is set to the latest publication date.
4. A warm Toss-style notice banner is shown above the report body:
   - "첫 방문 선물! 24시간 동안 모든 최신 거장 리포트를 마음껏 열람하실 수 있어요." ("A gift for your first visit! Read all the latest guru reports as much as you like for 24 hours.")

### UC-3: After the 24-hour trial expires (regular Free user) clicking a recent report
1. A user 24 hours past sign-up is switched to the regular Free tier.
2. Clicking a date within the last 30 days opens the **"Trial ended — upgrade to Pro" modal**.
   - Copy: "어제 무료 체험은 어떠셨나요? 매일 실시간으로 업데이트되는 13인 거장 AI 리포트를 계속 받아보시려면 Pro로 시작해보세요." ("How was your free trial yesterday? To keep getting the 13-guru AI reports updated in real time every day, start Pro.")
   - Button: `Pro 시작하기 (월 2,900원 / 하루 96원)` ("Start Pro (₩2,900/month — ₩96/day)")

---

## 4. Payment and subscription lifecycle (PortOne V2)

### UC-3: Plan selection and server-side payment verification (confirm)
1. The user picks a plan in the pricing modal:
   - **Monthly recurring plan (₩2,900/month)**: card registration (billing key issuance) through the PortOne payment window.
   - **Yearly plan (₩29,000/year, 2 months free)**: recurring card billing or a one-off payment.
2. When the payment window approves:
   - The client sends the payment identifier (`paymentId` / `billingKey`) to `POST /api/billing/confirm`.
   - The server calls the PortOne V2 REST API directly to verify the payment actually happened (`status === 'PAID'`) and that the amount was not tampered with.
   - The server records the `subscriptions` (`tier = 'pro'`, `current_period_end`) and `payment_transactions` (`amount`, `card_last4`, `receipt_url`) tables safely in a transaction.
   - The client state switches to Pro immediately and the last month's reports are unlocked.

### UC-4: Subscription cancellation and prorated partial refund (cancel)
1. When a Pro user clicks "Cancel subscription" in membership management (`/account`), a confirmation modal shows the proration result (days used, deduction, estimated refund, or end-of-service date).
2. On confirmation the client calls `POST /api/billing/cancel`, and the server computes the proration from the actual payment records in the DB.
   - **Within 7 days of payment**: call the partial-cancel API `POST /payments/{paymentId}/cancel` (refund the remainder after deducting the days used) → expire the subscription immediately (`tier = 'free'`, `status = 'expired'`) and update the payment record to `partial_refunded` (`refunded` if the full amount).
   - **After 7 days**: block the next cycle's automatic payment with `DELETE /billing-keys/{billingKey}` → `status = 'canceled'`, Pro kept until `current_period_end`.
3. If the PortOne call fails, the DB state is left unchanged and an error toast is shown.
4. If `PORTONE_API_SECRET` is not set or the payment ID is a test ID (`_test_`), the server responds with a simulated success.

### UC-5: Membership management screen (`/account`)
- Entry: the black `PRO MEMBER` / `TRIAL MEMBER` badge in the header, or "Membership management" in the profile dropdown.
- **Pro**: plan (monthly/yearly), status (active / cancellation scheduled), days remaining, next payment date or end-of-service date, payment method (last 4 card digits), payment history (date, plan, amount, status, receipt), cancel button.
- **Trial**: remaining trial time + "Start PRO" CTA.
- **Free**: Free notice + "Start PRO" CTA; shows past payment history if any.
- Not logged in: login prompt.
