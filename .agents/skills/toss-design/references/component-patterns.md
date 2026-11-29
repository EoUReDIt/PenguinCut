# Component Patterns — Toss-Style Implementation Specs

Specs to follow when implementing the behavior of Toss Design System (TDS) components yourself in a general frontend (React/RN/web).
In the actual Toss partner environment, prefer the `@toss/tds-mobile` package.

## Button

| Property | Spec |
|---|---|
| size | small / medium / large / xlarge — touch area ≥ 44px at any size |
| variant | `fill` (filled with the accent color, one per screen) / `weak` (light background, secondary) |
| display | inline / block / full (full width — for bottom CTAs) |
| state | `loading` (inline spinner, immediately on click), `disabled` |

- Icon-only buttons require an `aria-label`.
- Apply `aria-busy` while loading and prevent double clicks.

## Fixed bottom CTA (BottomCTA)

A pattern that pins the screen's key action to the bottom.

- Includes safe-area padding (`env(safe-area-inset-bottom)` / RN SafeAreaView).
- When the keyboard comes up, it attaches **right above the keyboard**.
- Lay a subtle gradient/background color behind it to keep it legible when it overlaps content.
- If two buttons are needed, place left (weak, secondary) / right (fill, primary) — the primary button is wider.
- Hiding/showing based on scroll direction is optional.

## BottomSheet

Use for choice inputs, extra information, and simple confirmations. **Prefer a bottom sheet over a modal** (thumb reachability).

- It must **always be closable** by tapping the dim area or going back.
- Choice list: check icon on the currently selected value; closes immediately on selection.
- Structure: header (title) + list/content + (if needed) bottom CTA.
- If the content is long, scroll inside the sheet; dragging to expand may be allowed.
- **Never open it automatically right after entering the service** (dark pattern).
- Apply a focus trap (block focus from moving to the background while open).

## Dialog

Use only for **important confirmations** where a bottom sheet isn't enough.

| Type | Buttons | Use |
|---|---|---|
| Alert | 1 ("확인" OK) | Completion / status-change notice |
| Confirm | 2 ("닫기" Close + action button) | Confirm destructive/important actions |

- The left button is **"닫기" (Close)** (never "취소" Cancel); the right one is an action label ("삭제하기" Delete).
- The confirm button for a destructive action uses the warning color (`#f04452`).
- Closing by clicking the dim area is allowed by default. When it must not close, give the dialog a slight shake (wiggle) to signal that.
- When it opens, set `aria-hidden` on the background and move focus into the dialog.

## Toast

Short notices and completion feedback. Doesn't interrupt the user's flow.

- Auto-dismiss: **3 seconds** with no button, **5 seconds** with an action button.
- Position: bottom by default. If there's a fixed bottom CTA, it appears **above the CTA**.
- Icon (check, etc.) + one line of copy + (optional) one action button.
- Accessibility: `aria-live="polite"` (assertive if urgent).

## TextField

- variant: `box` (default rectangle) / `line` (underline) / `big·hero` (large, attention-grabbing input for amounts, etc.).
- Composition: label + input + help (supporting message) + error message.
- On error: warning color on the border/label + **positive guidance copy** ("8자 이상 입력해 주세요" — "Please enter at least 8 characters").
- Show currency symbols/units with `prefix`/`suffix` (`₩`, `원`, `%`).
- Clear button and show-password toggle go on the right.
- Fixed formats (phone numbers, verification codes) use split inputs + automatic focus advance.
- Mobile: an `inputMode`/`keyboardType` suited to the purpose (numeric keypad for numbers).

## ListRow

A three-area structure: left (icon/image) / contents (1–3 lines of text) / right (value, arrow, button).

- The whole row is the tap target (height ≥ 48px recommended), with touch feedback (slightly darker).
- Rows that navigate get a chevron (>) on the right.
- Text: 1 line (title only) / 2 lines (title + description) / right-aligned value variants.
- Dividers are light (`#e5e8eb`) or replaced with spacing.
- Section header (ListHeader): title + (optional) a "전체 보기" (See all) link on the right.

## Skeleton

Placeholders resembling the real layout while loading.

- Mimic the shape of the real content (icon circle + 2 text bars, etc.).
- Repeat 3–5 times + a subtle shimmer animation.
- There must be no layout shift when loading finishes (skeleton and real row heights match).

## SegmentedControl / Tab

- SegmentedControl: switches between 2–4 mutually exclusive options (radio semantics). `role="radiogroup"`.
- Tab: switches content areas within a screen. With many items, horizontal scroll (fluid). `role="tablist"`, supports notification badges (red dot).
- In both, the selected state must be clear through color + weight.

## Switch / Checkbox

- Switch: an on/off that applies immediately. `role="switch"` + `aria-checked`. Always with a label (saying what it turns on).
- Checkbox: selections before submitting a form. Consent lists use the "전체 동의" (Agree to all) + individual items (with required/optional badges) pattern.
- The touch area, including the label text, is at least 44px.

## Badge (status badge)

- variant: `fill` (strong emphasis) / `weak` (light background + dark text, the recommended default).
- Colors follow a fixed meaning system: blue = info/in progress, green = success, red = warning/important, yellow/orange = pending.
- Don't splash three or more emphasis badge colors on one screen.

## EmptyState / Result

- Composition: figure (emoji/icon/illustration) + title (the situation, in haeyo-che) + description (next action) + (optional) button.
- Success/failure result screens use the same structure — failure screens especially need a retry button and a kind explanation.

## ProgressBar / Stepper

- Long tasks (upload, generation, review) show the current position with a progress bar (0–1) or a step stepper.
- Animate progress changes smoothly.
- Multi-step forms get a ProgressStepper at the top (current step emphasized, completed steps checked).

## Responsive layout & safe area (common)

- Notches, camera holes, home bars → handle with safe-area padding (`env(safe-area-inset-*)`).
- Don't compute coordinates from physical pixel resolution — design against a single logical resolution (viewport) and only provide 1x/2x assets.
- Touch devices: no interactions that rely only on hover.
- Testing: 2–3 devices with different aspect ratios + 1 device with a large safe area + 1 small screen.

## Accessibility summary

| Component | Required handling |
|---|---|
| Icon button | `aria-label` |
| Loading button | `aria-busy` |
| Switch | `role="switch"`, `aria-checked` |
| SegmentedControl | `role="radiogroup"` / `radio` |
| Tab | `role="tablist"` / `tab`, `aria-selected` |
| Toast | `aria-live` |
| Dialog/Sheet | Focus trap, `aria-hidden` on the background |
| Accordion | `aria-expanded` |
| Decorative image | `alt=""` |
