# Product Hunt Launch

Target: producthunt.com
Format: register the product with a maker account → schedule a launch date
Nature: one-off English-speaking traffic. If you rank near the top on launch day, hundreds to thousands of visits pour in, but **it's over the next day**. That's why it belongs last, once the servers and links are stable.

## Product information

**Name**

```
PenguinCut
```

**Tagline (60-character limit)**

```
Turn hours of footage into one cinematic highlight
```

Alternatives:
- `AI highlight editor that runs in your browser` (48)
- `Long videos in. One cinematic highlight out.` (44)

**Description (260-character limit)**

```
PenguinCut finds the best moments in long footage and cuts them into one cinematic highlight — 16:9 or 9:16 — with captions, music, and intro/outro. Analysis and rendering run in your browser, so originals stay on-device. Free AI models included. 7 languages.
```

**Topics** (choose 3)

- Video
- Artificial Intelligence
- Content Creation

**Pricing**

```
Free
```

**Link**

```
https://penguincut.com
```

## First comment (maker comment)

This is the most important post on Product Hunt. Write about **why you built it**, not a product description.

```
Hi Product Hunt 👋

I built PenguinCut because I had 40 minutes of travel footage I never touched. Opening an editor meant an hour of scrubbing before I made a single cut, so I didn't.

So I flipped it: the AI picks the candidates, and I only review and adjust.

How it works:
1. Frames are sampled in your browser — the original file never leaves your device.
2. A vision model scores those frames and returns candidate moments as JSON.
3. Candidates are filtered (min 1s, no overlaps) into a cut list.
4. You review, trim, reorder.
5. Canvas + MediaRecorder + Web Audio render the final film in the browser — 16:9 for YouTube or 9:16 for Shorts — with intro, date/place bridges, outro, music, captions.

Two things I deliberately kept: rendering in the browser (server cost doesn't scale with video length, which is how the free tier survives) and a frame you choose up front — 16:9 or 9:16 — so captions and crop are laid out for that format from the start.

It supports 7 languages, and the bundled AI models are free — you can also plug in your own API key.

I'd love to know: what would you actually use this for — travel, weddings, sports, or something else? And do you mostly publish horizontal, vertical, or both?

Thanks for looking 🙏
```

## Gallery images (ready)

There are six 1270×760 PNGs in `docs/launch/assets/`. All were captured from **a single session** at `https://penguincut.com/studio` in which three real clips (55.8 s) were uploaded and AI analysis was run. They are the screen as-is, with no compositing or retouching.

| Order | File | Caption | What it shows |
| --- | --- | --- | --- |
| 1 | `ph-01-editor.png` | `AI picks the moments. You keep control.` | 16:9 preview + 3 AI cuts + timeline + music |
| 2 | `ph-02-ai-analysis.png` | `It watches the footage, then proposes the cuts.` | Analysis of 3 clips at 56% progress |
| 3 | `ph-03-bridges.png` | `Transitions only where the scene changes.` | Date/place bridge presets |
| 4 | `ph-04-music.png` | `Built-in music, or bring your own track.` | Dreaming.mp3 at 30%, audio lane |
| 5 | `ph-05-export.png` | `55.8s in. 16.4s out. Rendered on your device.` | 71% shorter, save as 1080p / SRT |
| 6 | `ph-06-date-bridge.png` | `The date bridge itself.` | 2022.11.08 → 2020.05.06 flip clock |

- **Images 1–3 are what decide it.** 4–6 can be added if you have time.
- Image 6 is optional. The set is complete with just five.
- Thumbnail (240×240): `ph-thumbnail-240.png`
- Review gallery: [`gallery.html`](./gallery.html) — move between images with ←/→, jump directly with 1–6

Paste the captions as-is into the PH image description fields. No text is composited into the images themselves.

## Launch-day checklist

- [ ] Confirm the site responds (`https://penguincut.com` returns 200, `/studio` loads)
- [ ] Scheduled time: **midnight Pacific time (00:01 PT)**, 5:01 PM Korea time (PST, as of November)
- [ ] Day: Tuesday, Wednesday, or Thursday. Mondays and Fridays bring heavy competition or scattered attention
- [ ] For 6–8 hours after launch, reply to comments right away (response speed affects ranking)
- [ ] Don't keep pasting the link in comments — it looks like spam
- [ ] Don't send "please upvote" messages to friends. PH detects it and lowers your ranking
- [ ] Post the launch link on the X account (`@penguincut_ai`) and the YouTube community tab

## Notes

- On Product Hunt you effectively get **one shot per product**. Don't schedule it until the screenshots and first comment are ready.
- Keep hype words (revolutionary, 10x, seamless) out of the English copy. PH commenters will call them out immediately.
- If you list it as "Free" but a paid model is actually the default, you lose trust. Right now the default model is free, so this is fine.
- Don't announce paid plans the day after launch. It's better to keep the free policy for at least a few weeks.
