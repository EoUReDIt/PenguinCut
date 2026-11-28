# Feedback Domain Database Schema

## 1. Table definitions

### `public.feedbacks` (feedback posts)
| Column | Data type | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | UUID | NO | `gen_random_uuid()` | Unique identifier |
| `user_id` | UUID | YES | NULL | Author's Supabase Auth UUID (null for guests) |
| `author_name` | TEXT | NO | - | Author nickname or profile name |
| `author_email` | TEXT | YES | NULL | Email for reply notifications |
| `category` | TEXT | NO | - | Category ('bug', 'feature', 'general') |
| `title` | TEXT | NO | - | Title (3–100 characters) |
| `content` | TEXT | NO | - | Body (10–2,000 characters) |
| `status` | TEXT | NO | `'received'` | Status ('received', 'reviewing', 'in_progress', 'completed', 'resolved') |
| `admin_reply` | TEXT | YES | NULL | Official reply from the operations team |
| `replied_at` | TIMESTAMPTZ | YES | NULL | When the official reply was posted |
| `like_count` | INTEGER | NO | `0` | Number of upvotes ("I need this too") |
| `is_private` | BOOLEAN | NO | `false` | Whether the post is private |
| `created_at` | TIMESTAMPTZ | NO | `timezone('utc', now())` | Created at |
| `updated_at` | TIMESTAMPTZ | NO | `timezone('utc', now())` | Last modified at |

### `public.feedback_likes` (upvote records)
| Column | Data type | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | UUID | NO | `gen_random_uuid()` | Unique identifier |
| `feedback_id` | UUID | NO | - | Feedback foreign key (ON DELETE CASCADE) |
| `user_id` | UUID | YES | NULL | Member user ID (ON DELETE CASCADE) |
| `client_id` | TEXT | YES | NULL | Browser token for non-logged-in guests |
| `created_at` | TIMESTAMPTZ | NO | `timezone('utc', now())` | Upvoted at |
