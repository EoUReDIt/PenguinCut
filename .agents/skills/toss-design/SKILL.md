---
name: toss-design
description: Toss-style frontend design guide + Impeccable visual polish rules — visual tokens (color, typography, shadow, radius), avoiding AI slop (purple gradients, nested cards, CLS), completeness of the six component states, UX writing (polite "haeyo-che" and positive phrasing), a 10-law UX checklist, component patterns (bottom sheet, bottom CTA, toast, skeleton, empty state), and a list of banned dark patterns. Always use this skill when building or polishing the UI of a Korean-language service — when writing, changing, or reviewing screen elements such as buttons, forms, modals, lists, loading, error, or empty states; when writing UI copy (microcopy, error messages, button labels); and when the user says "토스처럼" (like Toss), "깔끔하게" (clean it up), "UX 개선" (improve the UX), "디자인 다듬어줘" (polish the design), or "디자인 리뷰" (design review).
---

# Toss Design

A guide for building Toss-style frontends. There are three core philosophies.

1. **Simple** — one purpose per screen (1 thing / 1 page). The system absorbs complexity, not the user.
2. **Clear** — always make what happens next predictable. Button labels, copy, and visual hierarchy all serve this goal.
3. **Warm** — the worst moments, like errors, empty screens, and waiting, are the most memorable (peak-end). Design those moments kindly.

Before writing UI code, use this document's tokens and patterns as defaults; run all copy through the UX writing rules; and use the checklists when reviewing.

> The product UI is Korean, so the copy examples below are in Korean, with English translations in parentheses. Keep writing user-facing copy in Korean.

## Visual system

Don't pick colors, shadows, or radii arbitrarily; use the tokens below as defaults.

### Color

| Role | Value | Use |
|---|---|---|
| Background | `#f7f9fc` (light) | Page background |
| Surface | `#ffffff` | Cards, sheets, modals |
| Text primary | `#191f28` | Titles, body |
| Text secondary | `#4e5968` | Supporting descriptions |
| Text tertiary | `#8b95a1` | Captions, disabled |
| Divider | `#e5e8eb` | Borders, dividers |
| **Accent (primary)** | `#3182f6` | CTAs, links, selected state — **this is the only accent color per screen** |
| Warning/up | `#f04452` | Errors, delete, (finance) price up |
| Success/down | `#03b26c` | Success, (finance) price down |
| Caution | `#ff9500` | Pending, on-hold states |

- When you need emphasis, don't add colors — solve it with **weight, size, and spacing**. Three or more accent colors on one screen means you're going the wrong way (Von Restorff).
- If you support dark mode, don't hard-code colors; wrap them in tokens (CSS variables, etc.), and make graphics a **mid-tone** that reads well in both modes.

### Shape · shadow · typography

```css
/* Card */
border-radius: 16px~24px;           /* small elements 8–12, cards 16–24 */
box-shadow: 0 2px 8px rgba(0,0,0,0.06);  /* opacity 0.05–0.08, always subtle */

/* Type hierarchy — build hierarchy with weight more than size */
Title: 20–24px bold  ·  Body: 15–17px regular  ·  Caption: 12–13px  (line-height ≈ 1.4–1.5)
```

- Always **chunk** numbers: `₩74,330` (O) / `74330` (X), `82%` (O) / `0.82` (X)
- Don't fix font sizes in px; consider relative units or a scale function so the user's accessibility setting (Larger Text) is respected.

### Avoiding visual defects & AI slop (Impeccable Rules)

Strictly exclude the sloppy frontend patterns LLMs produce out of habit (AI slop).

| Banned pattern (X) | Recommended pattern (O) | Rationale |
|---|---|---|
| **Overused purple/indigo gradients** | A single Toss blue (`#3182f6`) + a plain monotone background | Escapes the cliché AI-generated look and avoids scattering attention |
| **Cards inside cards (nested cards)** | Divide information within a single card using spacing and dividers | Removes visual fatigue from excessive nested borders |
| **Heavy drop shadows (blur 15px+)** | A single subtle shadow (`rgba(0,0,0,0.06)`) | Keeps a natural balance between flatness and depth |
| **Skeleton dimensions that don't match the real content** | Skeletons that match the final rendered height/width 1:1 | Eliminates layout shift (CLS) on render |
| **Insufficient contrast (overused gray text)** | Meet WCAG AA (keep body text contrast at 4.5:1 or higher) | Ensures outdoor legibility and accessibility for low-vision users |

### Completeness of the six component states (State Completeness)

Interactive elements (buttons, inputs, cards, etc.) must visually define all six states below with none missing.

1. **Default:** calm, stable visual weight
2. **Hover (web):** a light brightness change (5–10% lighter or darker)
3. **Active/Pressed:** `scale(0.98)` or a slight physical press feedback
4. **Focus-visible:** a clear 2px focus ring during keyboard navigation
5. **Disabled:** 40% opacity + `cursor: not-allowed` (consider a tooltip/hint explaining why it can't be clicked)
6. **Loading:** instead of showing a spinner alone, switch to an inline indicator while keeping the text/size (prevents the button layout from collapsing)

## UX writing — 5 rules

Apply to **all** user-facing copy (buttons, errors, empty states, toasts, placeholders). Detailed rules and conversion examples are in [references/ux-writing.md](references/ux-writing.md).

| # | Rule | X | O |
|---|---|---|---|
| 1 | **Haeyo-che** — in every situation | 삭제되었습니다 (formal "It has been deleted") | 삭제했어요 (friendly "Deleted it") |
| 2 | **Active voice** — drop passive '~었/되' forms | 전송이 완료됐어요 ("Sending has been completed") | 전송했어요 ("Sent it") |
| 3 | **Positive** — say how to do it, not what can't be done | 잔액이 부족해 송금할 수 없어요 ("Can't send: insufficient balance") | 10,000원을 채우면 보낼 수 있어요 ("Top up ₩10,000 and you can send it") |
| 4 | **Casual honorifics** — no over-politeness | 확인하시겠어요? (overly deferential "Would you like to confirm?") | 확인할까요? ("Shall we confirm?") |
| 5 | **No noun+noun** — unpack into verbs | 계좌 개설 완료 ("Account opening complete") | 계좌를 만들었어요 ("Your account is ready") |

- The left (secondary) button in a dialog is always **"닫기" (Close)** — never "취소" (Cancel).
- CTA labels say exactly what happens when pressed: rather than "확인" (OK), use **"삭제하기" (Delete), "보내기" (Send), "가입하기" (Sign up)**.

## Required interaction patterns

### Loading — skeletons; no spinner on its own (Doherty threshold: feedback within 0.4 s)

```jsx
// ❌ Empty screen + only a spinner
{loading && <Spinner />}

// ✅ Reserve the layout with skeletons
{loading
  ? [1, 2, 3].map((i) => <SkeletonRow key={i} />)
  : items.map((item) => <ItemRow key={item.id} item={item} />)}
```

- Buttons switch to an inline loading state immediately on click (`loading` prop).
- Long-running tasks (uploads, generation) show step-by-step **progress**.

### Empty state — never leave it cold (peak-end)

```jsx
// ❌ <Text>데이터가 없습니다</Text>   ("There is no data")

// ✅ Icon + haeyo-che guidance + next action
<EmptyState
  icon="📭"
  title="아직 주문한 내역이 없어요"        // "You haven't ordered anything yet"
  description="첫 주문을 하면 여기에 나타나요"  // "Your first order will show up here"
/>
```

### Errors — don't blame the system; guide the next action

`"에러 발생"` ("Error occurred") (X) → `"잠시 연결이 어려워요. 조금 뒤에 다시 시도해 주세요."` ("We're having trouble connecting. Please try again in a moment.") (O). Give short positive feedback (toast, check animation) at moments of success (done, saved) too.

### Choice inputs — a bottom sheet instead of mixing chips/dropdowns

Unify repeatedly chosen items into the pattern **read-only select box → tap to open a bottom sheet → single-select list (check mark on the current value) → closes immediately on selection**. Choice items of the same type reuse the same height/padding/chevron icon.

### Primary action — fixed bottom CTA

The screen's key action is a single CTA button fixed at the bottom. Include safe-area padding, and when the keyboard comes up, attach it above the keyboard. Touch targets are **at least 44px** (48–56px recommended), with 8px or more between adjacent buttons (Fitts).

For per-component implementation specs (button, bottom sheet, dialog, toast, list, input field, etc.), read [references/component-patterns.md](references/component-patterns.md).

## Banned dark patterns — 5

Always flag these in code review.

1. **Bottom sheet/popup right after entry** — no initial interruptions such as ads or notification consent
2. **Interruptions that block going back** — no sheets/modals to prevent leaving
3. **No way to say no** — every prompt offers a "나가기/다음에" (Leave / Later) option
4. **Unexpected ads** — no full-screen ads in the middle of a flow
5. **Unclear CTAs** — the label alone must tell you what happens when you press it

Graphics or copy expressing negative emotions (begging, pleading, displeasure) are also dark patterns. Also banned are **visual signals that don't match the situation**, such as an exclamation mark when there's no error or a loading icon when there's no need to wait.

## 10 UX laws — quick checklist

After writing UI (or when reviewing), check against the table below. Detailed explanations and per-item checklists for each law are in [references/ux-laws.md](references/ux-laws.md).

| # | Law | Core rule | Code criterion |
|---|---|---|---|
| 1 | Jakob | Keep familiar patterns | Standard screen structure of similar services |
| 2 | **Fitts** | Touch targets ≥ 44px | `paddingVertical ≥ 11` + 8px spacing |
| 3 | **Hick** | ≤ 7 choices | Group or split into steps when exceeded |
| 4 | Miller | Group information by chunking | `₩74,330`, `82%`, 5–9 items per section |
| 5 | Postel | 1 thing / 1 page | Minimize input fields per screen + sensible defaults |
| 6 | **Peak-end** | Make empty states and errors warm too | Emoji + haeyo-che guidance |
| 7 | Tesler | The system absorbs complexity | Recommended defaults, automatic calculation |
| 8 | Aesthetic-usability | Consistent tokens | This document's colors, shadows, radii |
| 9 | Von Restorff | Emphasize only one important thing | One filled CTA per screen |
| 10 | **Doherty** | Feedback within 0.4 s | Skeletons, inline loading |

(The **bold items** are violated most often in practice.)

## References

| Situation | File to read |
|---|---|
| Writing or polishing copy | [references/ux-writing.md](references/ux-writing.md) |
| Needing rationale for screen design or code review | [references/ux-laws.md](references/ux-laws.md) |
| Implementing components such as buttons, sheets, toasts | [references/component-patterns.md](references/component-patterns.md) |

> Note: if you're working in the actual Toss partner environment (Apps in Toss), consider using the `@toss/tds-mobile` package before implementing things yourself. The patterns in this skill are for reproducing that system's behavior in a general frontend.
