# Feedback Domain Architecture

## 1. Component structure and data flow

```mermaid
graph TD
    ClientApp[Client UI: /feedback & FAB]
    SubContext[SubscriptionContext: user, isAdmin]
    FBClient[lib/feedbackApi.ts]
    APIRoute[Next.js API: /api/feedback/*]
    AdminGuard[requireAdmin]
    DB[(Supabase: public.feedbacks & feedback_likes)]

    ClientApp -->|list, create, upvote| FBClient
    SubContext -->|auth token / is admin| FBClient
    FBClient -->|HTTP Fetch + Bearer Token| APIRoute
    APIRoute -->|admin-only API check| AdminGuard
    APIRoute -->|Server Supabase Client| DB
```

---

## 2. Authorization matrix

| Endpoint | Method | Non-logged-in guest | Regular logged-in user | Admin (`is_admin = true`) |
| :--- | :--- | :--- | :--- | :--- |
| `/api/feedback` | GET | All public posts | Public posts + own private posts | Everything, including private posts |
| `/api/feedback` | POST | Can post with a nickname | Posts with auto-mapped profile | Can post |
| `/api/feedback/[id]/like` | POST | One upvote | One upvote | One upvote |
| `/api/feedback/[id]/admin` | PATCH | Blocked (401/403) | Blocked (403) | Can change status and post official replies |
| `/api/feedback/[id]/admin` | DELETE | Blocked (401/403) | Blocked (403) | Can delete posts |
