# Feedback Domain (Feedback & Feature Suggestions)

## 1. Domain definition
This domain collects **pain points (bugs/errors)** and **wished-for features (feature suggestions/improvement ideas)** from users of the Reportist Research service, and builds a sustainable product-improvement cycle through upvotes from other users, a transparent status lifecycle run by the operations team (`Received` → `Reviewing` → `In development` → `Shipped`), and official replies.

---

## 2. Core DDD model

### A. Entities
- **`Feedback` (Root Entity)**
  - `id`: UUID (unique identifier)
  - `userId`: UUID? (logged-in user identifier; null for non-logged-in guests)
  - `authorName`: String (author display name — guest nickname or user nickname)
  - `authorEmail`: String? (optional email entered by users who want reply notifications)
  - `category`: `FeedbackCategory` ('bug' | 'feature' | 'general')
  - `title`: String (title, 3 to 100 characters)
  - `content`: String (details, 10 to 2,000 characters)
  - `status`: `FeedbackStatus` ('received' | 'reviewing' | 'in_progress' | 'completed' | 'resolved')
  - `adminReply`: String? (official review/action reply from an admin)
  - `repliedAt`: Timestamp? (when the admin reply was written)
  - `likeCount`: Number (number of upvotes/recommendations)
  - `isPrivate`: Boolean (private post — visible only to the author and admins)
  - `createdAt`: Timestamp (created at)
  - `updatedAt`: Timestamp (last modified at)

### B. Value Objects
UI labels are shown in Korean; English translations are in parentheses.
- **`FeedbackCategory`**:
  - `feature` ("기능 제안" — Feature suggestion): request for a new feature or analysis metric
  - `bug` ("불편한 점" — Pain point): an error or inconvenience encountered while using the service
  - `general` ("기타 의견" — Other comments): general feedback such as praise or questions
- **`FeedbackStatus`**:
  - `received` ("접수됨" — Received): suggestion registered, waiting for the operations team
  - `reviewing` ("검토하고 있어요" — We're reviewing it): operations and dev teams are assessing feasibility
  - `in_progress` ("개발하고 있어요" — We're building it): feature development or bug fix in progress
  - `completed` ("반영을 마쳤어요" — It's shipped): feature deployed or issue resolved
- **`FeedbackLike`**:
  - `feedbackId`: UUID
  - `userId`: UUID? / `clientId`: String?
  - Guard against duplicate upvotes on the same feedback

### C. Domain Services
- **`FeedbackModerationService`**:
  - Verifies admin (`is_admin = true`) permission, then applies status transitions and registers official replies
  - Hides/deletes inappropriate posts
- **`FeedbackValidationPolicy`**:
  - Validates a minimum title length of 3 characters and a minimum body length of 10 characters
  - Permission-based visibility guard for private posts (only the author or an admin may view)

---

## 3. Core business invariants

1. **Guest posting is allowed**:
   - Under the open-beta policy, feedback can be submitted without logging in, just by entering a nickname.
   - However, when a logged-in user writes a post, that user's `user_id` and profile name are permanently attached automatically.
2. **Private post protection (Privacy Guard)**:
   - For feedback with `is_private = true`, the full body and author must never be exposed to third parties other than the author (`auth.uid() = user_id`) or a system admin (`is_admin = true`).
3. **Upvote idempotency**:
   - The same user (`user_id` for logged-in users, the browser-unique token `clientId` for guests) can upvote a single feedback item only once; duplicate calls must not inflate the upvote count.
4. **Status change and admin reply permissions**:
   - Only system admins (`user_profiles.is_admin = true`) may change a feedback item's `status` or write an official reply (`admin_reply`).
5. **Follow Toss-style UX writing**:
   - All user-facing status text, error messages, and completion messages use the polite "haeyo-che" (해요체) form and positive verbs.
