# Delete Confirmation Modal — Copy Improvement Proposal

> The UI copy is Korean; English translations are given in parentheses.

## Current state

| Element | Current copy |
|---|---|
| Title | 경고 ("Warning") |
| Body | 정말 삭제하시겠습니까? 삭제된 데이터는 복구가 불가능합니다. ("Do you really wish to delete? Deleted data cannot be recovered.") |
| Buttons | [취소 Cancel] [확인 OK] |

## Problems

1. **The title "경고" (Warning) gives no information** — you can't tell what the warning is about, and it feels like a system error, causing unnecessary anxiety. The title should carry the question/action itself so users understand the situation without reading the body.
2. **The "확인" (OK) button is ambiguous** — it performs a destructive action (deletion), yet it's labeled "OK", so it's unclear what is being confirmed. There's a high risk of habitually pressing "OK" and deleting by mistake. Button labels should state the resulting action as-is.
3. **Stiff written style** — "~하시겠습니까" and "불가능합니다" are formal but imposing. "복구할 수 없어요" ("can't be recovered") is understood more immediately than the near-double-negative "복구가 불가능합니다" ("recovery is impossible").
4. **The intensifier "정말" (really)** — gives the impression of pressuring the user. Clearly stating the consequence (can't be recovered) is enough to make people careful without an intensifier.

## Proposal (recommended)

| Element | Improved copy |
|---|---|
| Title | 삭제할까요? ("Delete this?") |
| Body | 삭제한 데이터는 다시 복구할 수 없어요. ("Deleted data can't be recovered.") |
| Buttons | [취소 Cancel] **[삭제 Delete]** |

### Improvements

- **The title is the question**: the single line "삭제할까요?" conveys both the situation and the decision required.
- **Button = action**: changing the confirm button to "삭제" (Delete) lets users know what will happen just by looking at the button. The title ("삭제할까요?") and the button ("삭제") pair up.
- **State the consequence plainly**: no threatening warning, just accurately stating that it can't be undone.
- **Soft conversational style**: "~할까요?" and "~없어요" lower the tone while keeping the same amount of information.

### If you can name what's being deleted (even better)

On screens where the item's name is known, it's best to put it in the title.

| Element | Improved copy |
|---|---|
| Title | '{항목 이름}'을(를) 삭제할까요? ("Delete '{item name}'?") |
| Body | 삭제하면 다시 복구할 수 없어요. ("Once deleted, it can't be recovered.") |
| Buttons | [취소 Cancel] **[삭제 Delete]** |

e.g. `'2025년 매매일지'를 삭제할까요?` ("Delete '2025 trading journal'?") — one more filter against users deleting the wrong item.

## UI handling guide (beyond copy)

- **Make the delete button a danger color (red)**: visually distinguishes it as a destructive action. Cancel uses a neutral (gray/secondary) style.
- **Keep the button order**: [Cancel] on the left, [Delete] on the right (the primary action position). But put the default focus (Enter) on [Cancel] to prevent accidental deletion.
- **Clicking outside the modal / ESC = cancel**: in destructive confirmation modals, an outside click is always treated as cancel.
- **One more step for bulk/critical data**: for bulk deletions that can never be recovered (an account, all records, etc.), consider an extra safeguard such as typing the item's name to confirm. That's overkill for ordinary item deletion.

## Before / After summary

```
Before                                  After
─────────────────────────────          ─────────────────────────────
경고                                    삭제할까요?
(Warning)                               (Delete this?)

정말 삭제하시겠습니까?                   삭제한 데이터는
삭제된 데이터는 복구가                   다시 복구할 수 없어요.
불가능합니다.                            (Deleted data can't be recovered.)
(Do you really wish to delete?
Deleted data cannot be recovered.)

[취소]  [확인]                          [취소]  [삭제(red)]
(Cancel) (OK)                           (Cancel) (Delete)
```
