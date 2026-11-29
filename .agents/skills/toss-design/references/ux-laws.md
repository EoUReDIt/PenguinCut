# 10 UX Laws — Design & Review Checklist

> Source: Jon Yablonski, *Laws of UX* (Korean edition: ≪UX/UI의 10가지 심리학 법칙≫), based on examples from the Toss app.
> Use it as a pre-UI checklist, a code review standard, and component design principles.
> The checklists apply to React, React Native, or plain web alike.

---

## 1. Jakob's Law

> Users judge a new product by the experience they've built up using other services.

- Follow the standard screen structure of similar services (e.g. for commerce: list → detail → cart → checkout).
- Completely new interactions force users to learn from scratch. Unless there's a clear reason to break the mental model, **keep familiar patterns**.

**Checklist**
- [ ] Do the core flows follow the standard order of similar services?
- [ ] Are tabs/menus where users would expect them?
- [ ] Are icons used with their commonly understood meanings? (heart = save/favorite, magnifier = search)

---

## 2. Fitts's Law

> The time to reach a target depends on its distance and size.

- **Touch targets at least 44×44px** (Apple HIG). Even if something is visually small, secure a touch area of 44 or more.
- **At least 8px** between buttons, chips, and icons — especially, don't put buttons with opposite meanings (delete/save) right next to each other.
- Put frequently used key actions at the **bottom of the screen**, where the thumb reaches easily.
- Lists should be laid out vertically to match eye movement and scrolling.

**Checklist**
- [ ] Is the total height of chip/choice buttons ≥ 44px? (based on `paddingVertical ≥ 11`)
- [ ] Is the touch area of icon buttons larger than the icon itself?
- [ ] Is there enough space between destructive and confirm buttons? (misclick risk)
- [ ] Is the key CTA at the bottom of the screen?

```jsx
// ❌ Too small (total height about 30px)
chip: { paddingVertical: 7, paddingHorizontal: 12 }

// ✅ Minimum standard (total height about 44px)
chip: { paddingVertical: 11, paddingHorizontal: 14 }
```

---

## 3. Hick's Law

> The more choices there are, the longer decisions take and the higher the cognitive load.

- **7 or fewer** choices visible on one screen.
- If there are more, **group** them or split them into steps (progressive disclosure).
- Choices that require jargon (thresholds, parameters, etc.) get labels/explanations for non-experts.

**Checklist**
- [ ] Does a single screen have no more than 7 chips/options?
- [ ] If it does, are they grouped into categories or collapsed under "더 보기" (See more)?
- [ ] Do difficult choices come with explanations?

---

## 4. Miller's Law

> Working memory can hold only about 7 (±2) items.

- Keep a section's list to **5–9 items**; if it's longer, collapse it under "더 보기" (See more).
- **Chunk** numbers: `₩74,330` (O) / `74330` (X), `82%` (O) / `0.82` (X), `010-1234-5678`.
- Group related information into cards/sections so it's perceived as a single chunk.

**Checklist**
- [ ] Do amounts have a currency symbol + thousands separators?
- [ ] Are ratios shown as percentages?
- [ ] Are long lists divided by section titles?

---

## 5. Postel's Law

> Be liberal in the input you accept, and conservative in how much input you ask for.

- **1 thing / 1 page**: one purpose per screen (or sheet).
- Fill in automatically any value the system can infer (address search, automatic format conversion).
- Accept input generously: normalize and accept card numbers with spaces/hyphens and emails with mixed case.

**Checklist**
- [ ] Is this screen really asking the user for just one thing (or the minimum)?
- [ ] Does every choice have a sensible default?
- [ ] Are inputs normalized (trim, strip hyphens, etc.)?

---

## 6. Peak-End Rule

> Users judge an experience not by the whole but by how they felt at its peak and at the end.

- **Errors, failures, and empty screens** are the most memorable moments. Use warm copy instead of cold system messages.
- Give short positive feedback at moments of success (done, saved, paid).
- Don't end an empty state with a single line of text; compose it as **icon/emoji + explanation of the situation + next action**.

**Checklist**
- [ ] Does the empty screen follow the "icon + you don't have ~ yet + it'll show up when you ~" structure?
- [ ] Are error messages in haeyo-che and positive phrasing?
- [ ] Is there feedback such as a toast/animation at the moment of completion?

```jsx
// ❌ Cold empty state
<Text>보유 항목이 없습니다</Text>   {/* "There are no held items" */}

// ✅ Warm empty state
<View style={styles.emptyState}>
  <Text style={styles.emptyIcon}>📭</Text>
  <Text style={styles.emptyTitle}>아직 담은 항목이 없어요</Text>        {/* "You haven't added anything yet" */}
  <Text style={styles.emptyDesc}>마음에 드는 것을 담으면 여기에 나타나요</Text>  {/* "Add something you like and it'll show up here" */}
</View>
```

---

## 7. Tesler's Law

> Every system has complexity that can't be removed. That complexity should be absorbed by the system, not the user.

- For complex settings (parameters, thresholds, option combinations), the system proposes optimal defaults and users adjust only when needed.
- Don't show raw data (probability 0.82, status codes) as-is; translate it into an interpreted result (82%, "Recommended").

**Checklist**
- [ ] Are there sensible defaults the user doesn't need to touch?
- [ ] Does it show interpreted meaning rather than raw values?
- [ ] Are on/off states shown together with a summary of the current settings?

---

## 8. Aesthetic-Usability Effect

> Good-looking designs are perceived as easier to use.

- Keep a clean hierarchy: background `#f7f9fc` / card `#ffffff` / text `#191f28`.
- Subtle shadows (`opacity 0.05–0.08`), rounded corners (`borderRadius 16–24`).
- Keep consistency with **a single** accent color, `#3182f6`.

**Checklist**
- [ ] Are card shadows and radii consistent across the whole screen?
- [ ] Are semantic colors (error `#f04452`, success `#03b26c`) unified?
- [ ] Is the text hierarchy (primary/secondary/tertiary) consistent?

---

## 9. Von Restorff Effect

> Among similar things, only the one that stands out is remembered.

- Differentiate only the single most important CTA with the fill style; the rest are weak/text buttons.
- Distinguish status badges by color, but three or more emphasis colors on one screen at once is overuse.
- **If everything is emphasized, nothing is.**

**Checklist**
- [ ] Is there one fill CTA per screen?
- [ ] Is the status badge color system consistent across screens?
- [ ] Is emphasis really applied only to "the most important thing"?

---

## 10. Doherty Threshold

> To keep users engaged, provide feedback within 0.4 seconds.

- Reserve the layout with a **skeleton UI** while data loads. If you use only a full-screen spinner, users see an empty screen.
- Switch buttons to an inline loading state immediately on click.
- Long tasks (generation, training, upload) show step-by-step **progress**.

**Checklist**
- [ ] Is a skeleton shown while a list loads?
- [ ] Do buttons have a loading state and respond immediately on click?
- [ ] Do long tasks show progress/steps?
- [ ] Is the pull-to-refresh indicator in the brand color?

```jsx
// ❌ Empty screen + only a spinner
{loading && <ActivityIndicator />}

// ✅ Keep the layout with skeletons
{loading
  ? [1, 2, 3].map((i) => <SkeletonRow key={i} />)
  : items.map((item) => <ItemRow key={item.id} item={item} />)}
```

---

## Quick summary

| # | Law | Core rule | Code criterion |
|---|---|---|---|
| 1 | Jakob | Keep familiar patterns | Standard structure of similar services |
| 2 | **Fitts** | Touch targets ≥ 44px | `paddingVertical ≥ 11`, 8px spacing |
| 3 | **Hick** | ≤ 7 choices | Grouping / splitting into steps |
| 4 | Miller | Chunking | `₩74,330`, `82%`, 5–9 per section |
| 5 | Postel | 1 thing / 1 page | Minimal fields + defaults |
| 6 | **Peak-end** | Make empty states and errors warm too | Emoji + haeyo-che |
| 7 | Tesler | The system absorbs complexity | Recommended defaults |
| 8 | Aesthetic | Consistent tokens | Unified shadows and colors |
| 9 | Von Restorff | Emphasize only one | One fill CTA per screen |
| 10 | **Doherty** | Feedback within 0.4 s | Skeletons, inline loading |

The **bold items** (Fitts, Hick, Peak-end, Doherty) are violated most often in practice — check them first during review.
