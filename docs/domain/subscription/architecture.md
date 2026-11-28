# Subscription & Auth Architecture (architecture.md)

## 1. System structure and interactions (Mermaid)

```mermaid
graph TD
    Client["Next.js Web Client<br/>(reportist-admin)"]
    SupabaseAuth["Supabase Auth<br/>(Google / Email)"]
    PortOne["PortOne V2 SDK<br/>(payment window & billing key)"]
    SupabaseDB[("Supabase DB<br/>(subscriptions / payments)")]
    NextApi["Next.js API Routes<br/>(/api/billing /api/auth)"]

    Client -->|1. Social login| SupabaseAuth
    SupabaseAuth -->|2. JWT session & profile| Client
    Client -->|3. Last-30-days report guard| Client
    Client -->|4. Payment request| PortOne
    PortOne -->|5. Payment / billing key done| Client
    Client -->|6. Verify payment & renew subscription| NextApi
    NextApi -->|7. Call payment verification API| PortOne
    NextApi -->|8. Activate subscription & update end date| SupabaseDB
    Client -->|9. Reflect subscription status in real time| Client
```

---

## 2. Permission decision flow (Date Guard)

```mermaid
sequenceDiagram
    autonumber
    actor User as User
    participant UI as Report viewer / date picker
    participant Guard as ReportAccessGuard (policy)
    participant Modal as ProUpgradeModal

    User->>UI: Open the date dropdown
    Note over UI: For Free users, the latest date older than 30 days is preselected
    User->>UI: Click a date within the last 30 days
    UI->>Guard: isDateRestricted(selectedDate, userTier)
    alt userTier == 'free' AND date >= 30 days ago
        Guard-->>UI: Access denied (Restricted)
        UI->>Modal: Show the Pro-only notice modal
        alt User clicks 'Cancel'
            Modal-->>UI: Keep the previous past date
        else User clicks 'Upgrade to Pro'
            Modal->>UI: Show plan comparison and open the payment window
        end
    else userTier == 'pro' OR date < 30 days ago
        Guard-->>UI: Access allowed (Allowed)
        UI->>UI: Load the report for that date
    end
```

---

## 3. Recurring billing (billing key) and end-date calculation

```typescript
export function calculateSubscriptionExpiry(
  currentPeriodEnd: Date | null,
  planType: 'monthly' | 'yearly',
  baseDate: Date = new Date()
): Date {
  // If existing Pro time remains in the future, extend from that date; otherwise from the current payment time
  const startFrom = currentPeriodEnd && currentPeriodEnd > baseDate ? currentPeriodEnd : baseDate;
  const expiry = new Date(startFrom);

  if (planType === 'monthly') {
    expiry.setMonth(expiry.getMonth() + 1);
  } else if (planType === 'yearly') {
    expiry.setFullYear(expiry.getFullYear() + 1);
  }
  return expiry;
}
```

---

## 4. Cancellation and prorated partial refund flow (Prorated Cancel Flow)

```mermaid
sequenceDiagram
    autonumber
    actor User as User
    participant AccountUI as Membership management (/account)
    participant CancelApi as Next.js API (/api/billing/cancel)
    participant PortOne as PortOne REST API
    participant DB as Supabase DB (subscriptions / payments)

    User->>AccountUI: Click "Cancel subscription"
    AccountUI->>AccountUI: Proration preview (deduction for days used & estimated refund)
    User->>AccountUI: Confirm cancellation
    AccountUI->>CancelApi: POST /api/billing/cancel (Bearer JWT)
    CancelApi->>DB: Look up latest payment (payment_transactions) and subscription status
    CancelApi->>CancelApi: calculateProratedRefund (days used since payment)
    alt Within 7 days of payment (prorated partial refund)
        CancelApi->>PortOne: POST /payments/{id}/cancel (amount: refundAmount)
        CancelApi->>DB: Update payment status to 'partial_refunded'
        CancelApi->>DB: Expire subscription immediately: status 'expired', tier 'free'
    else More than 7 days after payment (stop auto-renewal)
        CancelApi->>PortOne: DELETE /billing-keys/{key} (delete billing key)
        CancelApi->>DB: Update subscription status to 'canceled' (Pro kept until end date)
    end
    CancelApi-->>AccountUI: Return cancellation result and refund info
    AccountUI-->>User: Status-change toast and immediate screen refresh
```
