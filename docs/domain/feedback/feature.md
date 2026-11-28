# Feedback Domain Feature Specifications

## 1. Use cases

| Use case ID | Feature | Primary actor | Description |
| :--- | :--- | :--- | :--- |
| **UC-FB-01** | List feedback | Anyone | Filter by category, sort by newest/most upvoted, and list with status badges |
| **UC-FB-02** | Submit feedback | Anyone (guest/member) | Submit with a title, body, category, nickname, and private flag |
| **UC-FB-03** | Upvote ("I need this too") | Anyone | Vote once for a desired feature suggestion or a relatable pain point |
| **UC-FB-04** | Status change and official reply | Admin | Transition a submission's status (`Received` → `Reviewing` → `In development` → `Shipped`) and post a team reply |
| **UC-FB-05** | Private feedback protection | System | Private posts are shown only to the author and admins and masked for everyone else |
| **UC-FB-06** | Delete post | Admin / author | Delete inappropriate posts or one's own post |

---

## 2. Detailed user scenarios

UI text in the product is Korean; quoted labels are given in Korean with an English translation.

### Scenario 1: Submit a new feature suggestion
1. The user clicks the top menu, the sidebar, or the floating feedback button (FAB) at the bottom right of the screen.
2. The `FeedbackWriteModal` opens.
3. The user selects **💡 기능 제안 (Feature suggestion)** as the category.
4. The user enters a title (e.g. "워런 버핏 외에 피터 린치 PEG 기준 정렬 기능이 있으면 좋겠어요" — "I'd love a sort by Peter Lynch's PEG, not just Warren Buffett's criteria") and content.
5. (If not logged in) the user enters a nickname.
6. Pressing [의견 남기기 (Leave feedback)] calls `POST /api/feedback`, shows a toast ("소중한 의견을 남겨주셔서 감사해요!" — "Thanks for sharing your valuable feedback!"), and adds the new feedback to the top of the list.

### Scenario 2: "I need this too" upvote
1. While browsing the feedback list, the user finds a feature suggestion card they like.
2. They click the card's `💡 나도 필요해요 (3)` ("I need this too (3)") button.
3. The button immediately turns blue (`text-[#3182f6]`, `bg-blue-50`) and the count changes to `4` within 0.1 seconds (optimistic UI update).
4. `POST /api/feedback/[id]/like` is sent to the server asynchronously and persisted.

### Scenario 3: Admin review and reply
1. A user logged in as an admin clicks the `[상태 변경 및 답변]` ("Change status & reply") button shown at the bottom of each card.
2. They change the status to `개발하고 있어요` ("We're building it") and enter an official reply (e.g. "제안해주신 PEG 기준 정렬 필터는 다음 주 정기 업데이트에 반영될 예정이에요." — "The PEG-based sort filter you suggested will ship in next week's regular update.").
3. Pressing [답변 등록하기 (Post reply)] calls `PATCH /api/feedback/[id]/admin`; the card's status badge changes to a blue `개발하고 있어요` and the admin reply bubble is rendered.
