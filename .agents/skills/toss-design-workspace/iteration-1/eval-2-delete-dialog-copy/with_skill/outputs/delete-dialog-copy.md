# Delete Confirmation Modal — Copy Improvement Proposal

> The UI copy is Korean; English translations are given in parentheses.

## Current → improved

| Element | Current | Improved |
|---|---|---|
| Title | 경고 ("Warning") | **삭제할까요?** ("Delete this?") (if you know the target, be specific, e.g. "메모를 삭제할까요?" — "Delete the note?") |
| Body | 정말 삭제하시겠습니까? 삭제된 데이터는 복구가 불가능합니다. ("Do you really wish to delete? Deleted data cannot be recovered.") | **삭제하면 되돌릴 수 없어요.** ("Once deleted, it can't be undone.") |
| Secondary button | 취소 ("Cancel") | **닫기** ("Close") |
| Primary button | 확인 ("OK") | **삭제하기** ("Delete") (warning color `#f04452`) |

### After the change

> **삭제할까요?** (Delete this?)
> 삭제하면 되돌릴 수 없어요. (Once deleted, it can't be undone.)
>
> [ 닫기 Close ] [ **삭제하기 Delete** ]

When the target is known, it's best to put it right in the title.

> **메모 3개를 삭제할까요?** (Delete 3 notes?)
> 삭제하면 되돌릴 수 없어요. (Once deleted, it can't be undone.)
>
> [ 닫기 Close ] [ **삭제하기 Delete** ]

## Why these changes

1. **Title "경고" (Warning) → a question title** — "Warning" is a noun label and doesn't say what needs to be decided. It was changed to "○○을 삭제할까요?" ("Delete ○○?") so the title alone explains the situation. Framing a confirmation (not an error) as a warning is also a visual signal that doesn't match the situation.
2. **"~하시겠습니까" → haeyo-che + casual honorifics** — "삭제하시겠습니까?" is formal and over-polite, so it became "삭제할까요?". "정말" (really) was dropped because the confirmation-modal format already conveys it.
3. **"복구가 불가능합니다" (recovery is impossible) → "되돌릴 수 없어요" (can't be undone)** — stripped the passive, Sino-Korean phrasing ("복구 불가능") and stated the consequence in one sentence. The standard form for confirming a destructive action is "state the consequence + action button".
4. **"취소" (Cancel) → "닫기" (Close)** — the left (secondary) button of a dialog is always "닫기". "취소" has a negative nuance, so it isn't used.
5. **"확인" (OK) → "삭제하기" (Delete)** — the label alone should tell you what happens when you press it. Executing a destructive action with a bland "OK" is an unclear CTA (a dark pattern).

## Implementation checklist

- The confirm (primary) button uses the warning color `#f04452`; the secondary button uses the weak variant — only one emphasized button per screen.
- Button touch targets ≥ 44px, 8px or more between adjacent buttons.
- Closing by clicking the dim area is allowed by default. On open, move focus into the dialog, set `aria-hidden` on the background, and trap focus.
- After deleting, give short positive feedback: a toast "삭제했어요" ("Deleted") (auto-dismiss after 3 seconds).
- If you know the number of items being deleted, include it in the title: "메모 3개를 삭제할까요?" ("Delete 3 notes?")
