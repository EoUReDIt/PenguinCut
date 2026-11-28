# UX Writing Guide — Toss Voice & Tone

Applies to all user-facing copy (buttons, titles, errors, toasts, placeholders, empty states, push notifications).
The goal is not "the politeness of a bank teller" but **"the feeling of a smart colleague at the next desk telling you"**.

> The product UI is Korean, so the X/O examples are Korean copy, with English translations in parentheses. These rules are about Korean grammar and register; keep writing the actual copy in Korean.

## 1. Haeyo-che — in every situation and context

Don't use the formal style (~습니다) or casual speech (반말). Apart from exceptions such as legal notices, everything is haeyo-che (the friendly polite ~요 ending).

| X | O |
|---|---|
| 저장되었습니다 ("It has been saved", formal) | 저장했어요 ("Saved it") |
| 로그인이 필요합니다 ("Login is required", formal) | 로그인이 필요해요 ("You need to log in") |
| 삭제하시겠습니까? ("Do you wish to delete?", formal) | 삭제할까요? ("Delete it?") |

## 2. Speak actively

Change passive expressions containing '~었' or '~되' into the active voice. Write as if the subject (the service or the user) took the action directly.

| X | O |
|---|---|
| 전송이 완료됐어요 ("Sending has been completed") | 전송했어요 ("Sent it") |
| 계좌가 개설되었어요 ("An account has been opened") | 계좌를 만들었어요 ("Made your account") |
| 인증이 실패되었어요 ("Verification has been failed") | 인증하지 못했어요 ("Couldn't verify you") |

## 3. Speak positively

Don't end with "can't / don't have / impossible"; say **how to make it work**.
This rule matters most in error messages — the moment you're blocked is the one people remember most (peak-end).

| X | O |
|---|---|
| 잔액이 부족해서 송금할 수 없어요 ("Can't send: insufficient balance") | 10,000원을 더 채우면 보낼 수 있어요 ("Add ₩10,000 more and you can send it") |
| 아직 사용할 수 없는 기능이에요 ("This feature isn't available yet") | 곧 만나볼 수 있어요. 준비 중이에요 ("Coming soon. We're getting it ready") |
| 잘못된 비밀번호입니다 ("Incorrect password") | 비밀번호가 달라요. 다시 확인해 주세요 ("The password doesn't match. Please check it again") |
| 네트워크 에러 발생 ("Network error occurred") | 잠시 연결이 어려워요. 조금 뒤에 다시 시도해 주세요 ("We're having trouble connecting. Please try again in a moment") |

**Dialog button rule**: the left (secondary) button is **"닫기" (Close)**. "취소" (Cancel) has a negative nuance, so don't use it.
The right (primary) button states the action as-is: "삭제하기" (Delete), "보내기" (Send), "나가기" (Leave).

## 4. Casual honorifics — over-politeness is impolite

Keep the honorific register, but strip out excessive deference.

| X | O |
|---|---|
| 확인하시겠어요? / 진행하시겠습니까? (overly deferential "Would you care to confirm / proceed?") | 확인할까요? / 진행할까요? ("Shall we confirm / proceed?") |
| 잠시만 기다려 주시기 바랍니다 ("We kindly request that you wait a moment") | 잠시만 기다려 주세요 ("Please wait a moment") |
| 고객님께 안내드립니다 ("We hereby inform our valued customer") | ○○님에게 알려드려요 ("Letting you know, ○○") |
| 계신, 여쭤볼게요 (honorific-heavy "residing", "may we humbly ask") | 있는, 확인할게요 (plain "in", "we'll check") |

## 5. Don't write '{noun}+{noun}'

Stacking Sino-Korean nouns makes copy read like a government document. Unpack it into verbs.
If it's hard to unpack, convert it to the form `{noun}가/를 {verb}해서`.

| X | O |
|---|---|
| 계좌 개설 완료 ("Account opening complete") | 계좌를 만들었어요 ("Your account is ready") |
| 본인 인증 필요 ("Identity verification required") | 본인인지 확인이 필요해요 ("We need to check it's you") |
| 조회 결과 없음 ("No query results") | 검색 결과가 없어요. 다른 단어로 찾아볼까요? ("No results. Try a different word?") |
| 송금 한도 초과 ("Transfer limit exceeded") | 한도보다 큰 금액이에요. 100만 원까지 보낼 수 있어요 ("That's over your limit. You can send up to ₩1,000,000") |

## CTA button labels

- The label alone must tell you what happens when you press it (a required item of the anti-dark-pattern policy).
- Instead of bland labels like "확인" (OK), "OK", or "예" (Yes), write the action/result, like **"가입하기" (Sign up), "삭제하기" (Delete), "1,000원 보내기" (Send ₩1,000)**.
- If the amount or quantity is fixed, it's even better to include it in the label: "3개 담기" (Add 3 to cart), "₩12,000 결제하기" (Pay ₩12,000).

## Templates by situation

| Situation | Form | Example |
|---|---|---|
| Empty state | Situation + next action | "아직 주문한 내역이 없어요" ("You haven't ordered anything yet") + "첫 주문을 하면 여기에 나타나요" ("Your first order will show up here") |
| Success toast | Say exactly what was done | "링크를 복사했어요" ("Copied the link") |
| Destructive action confirmation | State the consequence + action button | "메모 3개를 삭제할까요? 삭제하면 되돌릴 수 없어요" ("Delete 3 notes? This can't be undone") [닫기 Close] [삭제하기 Delete] |
| Input help | Explain the format | "8자 이상, 숫자를 포함해 주세요" ("At least 8 characters, including a number") |
| Loading (long) | What it's doing | "결제를 확인하고 있어요…" ("Checking your payment…") |

## Self-check

After writing copy, check these four things in order:

1. Is it haeyo-che?
2. Is it free of '~었/되/시겠' forms?
3. If any sentence ends negatively, can you turn it into "how to make it work"?
4. Is there any label that's just a list of nouns? (If so, use a verb)
