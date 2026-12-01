# PenguinCut (penguincut.com)

> **Self-hosted home-lab guide:** See the root [`README.md`](../README.md) for original-source attribution, fork deviations, `scripts/precheck.sh` / `precheck.ps1` usage, Coolify setup, and `docker-compose.yml` instructions.

> **AI-powered dramatic video highlight generator**
> A web application where AI precisely finds only the most dramatic, decisive moments across multiple videos and stitches them together directly in the browser into one finished highlight video.

- Marketing landing page: `https://penguincut.com/` (+ `/ko/`, `/ja/`, `/zh/`, `/es/`, `/fr/`, `/de/`)
- App (studio): `https://penguincut.com/studio`
- Current version: **v1.3.0** (see Studio Settings → Patch Notes for per-version changes)

---

## 🌟 Key features

1. **Pure in-browser processing (100% Client-Side Privacy)**
   - Large source videos are never uploaded to an external server; they are processed safely in the browser's local memory (Blob URLs).
2. **Video-specific LLM models & reasoning effort selection**
   - Offers only high-performance vision models that support the video modality in the AI Gateway (`reportist-ai-gateway`), such as `Thinking Machines Inkling` and `Dots Studio Dots3-Note`.
   - The reasoning effort option (High, Medium, Low) controls the depth of analysis.
3. **Fast in-browser canvas compression (stays within Vercel's 4.5MB serverless limit)**
   - Quickly resamples the source video into an ultra-light HTML5 Canvas-based video and sends it to the AI Gateway sequentially.
4. **Automatic extraction and validation of dramatic segments as JSON**
   - Strictly parses and clusters non-overlapping timestamp segments of at least 1 second (`duration >= 1.0s`).
5. **Pure in-browser cutting & stitching**
   - Uses `HTML5 Canvas + MediaRecorder API + Web Audio API` to smoothly merge the high-quality dramatic segments of the source videos into a single video file.
6. **Reportist Admin / Toss-style premium UI**
   - Pretendard & Inter fonts, intuitive step-by-step pipeline progress, a highlight chapter index bar, and one-click download.
7. **Landscape 16:9 · portrait 9:16 multi-format**
   - Supports 9:16 output for Reels/Shorts/TikTok, subject-aware cropping, platform safe-area captions, and 17 motion templates.
8. **Full localization in 7 languages**
   - Korean, English, Japanese, Chinese, Spanish, French, and German UI, plus multilingual landing/SEO pages.
9. **Wider choice of AI models**
   - Offers PenguinCut free models, multi-provider bring-your-own-key (BYOK), and OpenCode models, along with real-time performance and privacy information.

---

## 🚀 Running locally

```bash
# Install dependencies
bun install
# or npm install

# Start the dev server (port 5175)
bun run dev

# Production build
bun run build
```

`npm run seo` runs automatically before dev/build to regenerate the landing pages and sitemap.

---

## 🌐 Connecting the penguincut.com domain

### Step 1: Create the Vercel project
1. In the [Vercel dashboard](https://vercel.com), click **Add New...** → **Project**
2. Deploy with this repository's `PilotPenguin-Highlighters` directory set as the root.
3. Go to the project's **Settings** → **Domains** menu.
4. Enter **`penguincut.com`** in the domain field and click **Add**.
5. Also add **`www.penguincut.com`** and set it to **Redirect** to `penguincut.com`.
6. Note the DNS record values Vercel shows you.

### Step 2: DNS settings at your domain registrar
1. Go to your registrar's **DNS settings** page.
2. Add the root domain record.
   - **Type**: `A`
   - **Host**: `@`
   - **Value**: the IP Vercel gives you (e.g. `76.76.21.21`)
3. Add the `www` record.
   - **Type**: `CNAME`
   - **Host**: `www`
   - **Value**: `cname.vercel-dns.com`
4. Save and wait for DNS propagation (usually 10 minutes to 48 hours).
5. Confirm that `https://penguincut.com/` loads and the HTTPS certificate is issued.

> Using Vercel's nameservers can be simpler. If you change the nameservers at your registrar to `ns1.vercel-dns.com` and `ns2.vercel-dns.com`, you can manage the DNS records in Vercel.

> Self-hosting instead of Vercel? See the Coolify guide: [`docs/architecture/coolify.md`](../docs/architecture/coolify.md).

---

## 🔍 SEO / Search Console

- Full operations guide: [`docs/seo/README.md`](docs/seo/README.md)
- Landing content/metadata: `seo/content.mjs`
- HTML/JSON-LD templates: `seo/template.mjs`
- sitemap: `https://penguincut.com/sitemap.xml`
- Put verification tokens in `SITE.verification` in `seo/content.mjs` and run `npm run seo`.
