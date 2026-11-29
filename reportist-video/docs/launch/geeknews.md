# GeekNews Introduction Post

Target: news.hada.io (GeekNews)
Format: **Show GN** — the official tag for introducing your own project.
Nature: developer community. Exaggerated marketing copy will definitely get called out. Writing honestly about why you built it and how it works gets a much better reaction.

> GeekNews is a Korean-language community, so the paste-ready copy below stays in Korean. An English translation follows each block for reference — do not post the translation.

## Title (pick one)

1. `Show GN: PenguinCut – 긴 영상을 16:9·9:16 하이라이트로 만들어 주는 브라우저 앱`
   ("A browser app that turns long videos into 16:9/9:16 highlights")
2. `Show GN: 영상 편집을 안 하려고 만든 AI 하이라이트 에디터 (100% 브라우저 렌더링)`
   ("An AI highlight editor I built so I wouldn't have to edit videos (100% in-browser rendering)")

Option 1 is better for search traffic; option 2 is better for click-through rate. Option 1 is recommended for the first post.

## Body

```
안녕하세요. 긴 영상에서 하이라이트만 뽑아 주는 브라우저 앱 PenguinCut을 만들었습니다.

여행 영상 30분, 웨딩 원본 2시간, 경기 녹화 90분 — 찍어 두고 한 번도 다시 안 본 파일이 쌓여 있었습니다. 편집 앱을 열고 컷을 고르는 과정이 귀찮아서, "가장 강한 순간 몇 개만 골라 16:9 또는 9:16 하이라이트로 붙여 주는" 도구를 만들었습니다.

동작 방식
1. 브라우저에서 영상의 프레임을 일정 간격으로 샘플링합니다. 원본 파일은 업로드하지 않습니다.
2. 샘플 프레임을 비전 모델에 보내 극적인 구간 후보를 JSON으로 받습니다.
3. 영상마다 1~3개의 결정적 구간을 받고, 각 구간을 1.5~4.5초로 제한하고 겹침을 제거해 컷 리스트로 만듭니다.
4. 사용자가 컷을 검토하고 자르거나 순서를 바꾼 뒤, Canvas + MediaRecorder + Web Audio로 브라우저에서 렌더링합니다.
5. 인트로, 날짜·장소 전환 브릿지, 아웃트로, 배경음악, 자막까지 한 번에 붙습니다.

기술적으로 신경 쓴 부분
- 원본 영상은 기기에 남습니다. 서버로 가는 건 샘플 프레임과 메타데이터뿐입니다.
- Vercel 서버리스의 4.5MB 요청 제한 때문에, 분석용 프레임을 캔버스에서 초경량으로 다시 샘플링합니다.
- 렌더링도 브라우저에서 하므로 서버 비용이 영상 길이에 비례하지 않습니다. 대신 긴 영상은 기기 성능을 탑니다.
- 7개 언어(한국어·영어·일본어·중국어·스페인어·프랑스어·독일어)를 지원합니다.

가격
기본 제공되는 AI 모델은 무료로 쓸 수 있고, 다른 모델을 쓰고 싶으면 자기 API 키를 연결할 수 있습니다.

한계도 있습니다
- 1시간 넘는 영상은 프레임 샘플링에 시간이 꽤 걸립니다.
- AI 컷은 짧게 나옵니다. 영상 하나당 1~3구간, 합쳐서 10초 안쪽이라 인트로·브릿지·아웃트로를 붙여 완성합니다. 많이 뽑는 게 아니라 가장 강한 것만 남기는 쪽을 택했습니다.
- 포맷은 새 프로젝트를 시작할 때 16:9 또는 9:16으로 고릅니다. 한 프로젝트에서 두 포맷을 동시에 뽑지는 않고, 9:16에서는 플랫폼별 안전 영역에 맞춰 자막과 크롭을 배치합니다.
- AI가 고른 컷이 항상 정답은 아니어서, 검토 화면에서 직접 손보는 걸 전제로 만들었습니다.

https://penguincut.com
```

English translation:

```
Hi. I built PenguinCut, a browser app that pulls just the highlights out of long videos.

30 minutes of travel footage, 2 hours of raw wedding video, 90 minutes of a game recording — files I shot and never watched again kept piling up. Opening an editing app and picking cuts was a chore, so I built a tool that "picks just a few of the strongest moments and joins them into a 16:9 or 9:16 highlight".

How it works
1. The browser samples video frames at a fixed interval. The original file is not uploaded.
2. The sample frames go to a vision model, which returns candidate dramatic segments as JSON.
3. It takes 1–3 decisive segments per video, limits each to 1.5–4.5 seconds, removes overlaps, and builds a cut list.
4. The user reviews the cuts, trims or reorders them, then it renders in the browser with Canvas + MediaRecorder + Web Audio.
5. The intro, date/place transition bridges, outro, background music, and captions are all added in one go.

Technical points I cared about
- Original videos stay on the device. Only sample frames and metadata go to the server.
- Because of Vercel serverless's 4.5MB request limit, the analysis frames are re-sampled ultra-light on a canvas.
- Rendering also happens in the browser, so server costs don't scale with video length. The trade-off is that long videos depend on device performance.
- It supports 7 languages (Korean, English, Japanese, Chinese, Spanish, French, German).

Pricing
The default AI models are free to use, and if you want a different model you can connect your own API key.

It has limits too
- Videos over an hour take quite a while to sample frames.
- AI cuts come out short. 1–3 segments per video, under 10 seconds combined, so the intro, bridges, and outro complete it. I chose to keep only the strongest moments rather than extract many.
- You choose 16:9 or 9:16 when starting a new project. A single project doesn't output both formats at once, and in 9:16 captions and crops are placed to fit each platform's safe area.
- The cuts the AI picks aren't always right, so it's designed on the assumption that you'll touch them up on the review screen.

https://penguincut.com
```

## Comment replies (prepared in advance)

| Expected question | How to answer |
| --- | --- |
| "Why not render on the server?" | Server cost would scale with video length, making the free tier unsustainable. Browser rendering uses the device's power instead, so the cost is zero |
| "Which AI model do you use?" | Frames are analyzed by a vision model through the AI Gateway. Models are designed to be swappable, and bringing your own key is supported |
| "What about privacy?" | Original files are not transmitted. Only sample frames are used for analysis. Rendering is local |
| "Does it do vertical video?" | Yes. Pick 9:16 in a new project to render for Shorts/Reels/TikTok. When turning landscape footage into 9:16, it crops based on the subject's position (top/center/bottom) |
| "Why are the cuts so short?" | By design: 1–3 segments per video, each trimmed to 1.5–4.5 seconds, keeping only the strongest. With the intro, bridges, and outro it comes to 30 seconds to a minute |
| "Any plans to monetize?" | The default models stay free. We're considering charging for advanced models or large-volume processing |
| "Is it open source?" | The frontend repository is public: https://github.com/inpiniti/penguincut |

## Notes

- GeekNews allows self-promotion, but **spamming the link again in your first comment or repeating promotion** will annoy people. Focus on answering questions.
- Post at a time when you can keep checking comments for 2–3 hours afterward. Weekday mornings 10–11 AM (Korea time) work well.
- Don't repost the same content within a few days.
