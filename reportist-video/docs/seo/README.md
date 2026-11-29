# PenguinCut SEO Operations Guide

This document summarizes the readiness for `penguincut.com` search visibility and the registration steps for Google Search Console, Bing, and Naver.
The code is already in place; **only the domain DNS connection and search-engine ownership verification need to be done from your own accounts**.

- Last updated: 2026-11-13
- Target site: `https://penguincut.com`
- Related code: `seo/content.mjs`, `seo/template.mjs`, `scripts/generate-seo-pages.mjs`
- Page generation: `npm run seo` (runs automatically on dev/build)

---

## 1. Currently implemented SEO setup

| Item | Status | Location |
| --- | --- | --- |
| Static landing pages crawlers can read | Done | `/`, `/ko/`, `/ja/`, `/zh/`, `/es/`, `/fr/`, `/de/` |
| noindex on the app page | Done | `/studio` → `<meta name="robots" content="noindex, follow">` |
| Per-language canonical | Done | `<link rel="canonical">` on each page |
| hreflang (7 languages + x-default) | Done | each page's `<head>` |
| Multilingual sitemap | Done | `https://penguincut.com/sitemap.xml` (index → `/sitemap-pages.xml`) |
| robots.txt | Done | `/robots.txt` (blocks API paths, declares the sitemap) |
| Structured data | Done | Organization, WebSite, WebPage, SoftwareApplication, FAQPage |
| Open Graph / Twitter Card | Done | `og-penguincut.png` (1200×630) |
| Mobile responsive | Done | verified from 390px |
| Old links preserved | Done | `/#projects`, `/#studio`, `/#community` → `/studio#...` |
| www → root 301 | Needs deployment config | `vercel.json` |
| Search Console ownership verification | **Needs user action** | section 3 below |
| Sitemap submission | **Needs user action** | section 3 below |

### URLs to index

Currently the index targets are the 7 language landing pages + 24 EN/KO content pages = **31 in total**. `/studio` is intentionally excluded. Use [`docs/seo/manual-actions.md`](manual-actions.md) as the reference for the full URL list and verification steps.

```
https://penguincut.com/          https://penguincut.com/ko/
https://penguincut.com/ja/       https://penguincut.com/zh/
https://penguincut.com/es/       https://penguincut.com/fr/
https://penguincut.com/de/
https://penguincut.com/compare/opusclip-alternative/
https://penguincut.com/compare/capcut-alternative/
https://penguincut.com/tools/youtube-highlight-maker/
https://penguincut.com/tools/video-to-shorts/
https://penguincut.com/tools/extract-video-frames/
(+ the /ko/ versions of the 5 content pages above, and the 7 existing about/privacy/terms/blog/use-case slugs)
```

---

## 2. Deployment prerequisites

The following must be in place before registering with Search Console.

1. **Connect the `penguincut.com` domain in Vercel**
   - Vercel project → Settings → Domains → add `penguincut.com`
   - Also add `www.penguincut.com` and set it to **Redirect to `penguincut.com`**
2. **DNS settings** (at your domain registrar)
   - Root domain: the A record Vercel tells you (`76.76.21.21`) or Vercel nameservers
   - `www`: CNAME → `cname.vercel-dns.com`
   - DNS propagation usually takes 10 minutes to 48 hours
3. **HTTPS certificate issued** (automatic on Vercel)
4. Confirm the 200 responses and redirects with the commands below

```bash
curl -I https://penguincut.com/
curl -I https://penguincut.com/ko/
curl -I https://penguincut.com/sitemap.xml
curl -I https://www.penguincut.com/        # 301 → https://penguincut.com/
curl -I https://penguincut.com/studio      # 200, X-Robots-Tag or meta noindex
```

> If `www` doesn't respond yet, the DNS connection isn't finished. Register with Search Console after the root domain is live.

---

## 3. Google Search Console registration

### 3-1. Add a property — domain property recommended

1. Go to [Google Search Console](https://search.google.com/search-console) (with the site owner's Google account)
2. Top left **Select property** → **Add property**
3. Choose **Domain** → enter `penguincut.com` → **Continue**
4. Copy the **DNS TXT record** shown
5. Add the TXT record in your domain's DNS management screen
   - Name/host: `@` (or empty)
   - Value: the full `google-site-verification=...` string
   - TTL: default
6. After DNS propagates, click **Verify** in Search Console

A domain property covers `http`, `https`, `www`, and subdomains in one place, so it's more convenient than a URL-prefix property.

### 3-2. Alternative — URL-prefix property

Use this when you can't edit DNS directly.

- **HTML file method**: the file `https://penguincut.com/google00cc3ed18672ae2e.html` is already in `public/`.
  However, it is only valid if **it was issued for the penguincut.com property**. If it came from a previous domain, download a new one, put it in `reportist-video/public/`, and redeploy.
- **HTML tag method**: copy **only the content value** of the `<meta name="google-site-verification" content="...">` that Search Console gives you into `SITE.verification.google` in `seo/content.mjs`, then `npm run seo` → redeploy → verify.

```js
// seo/content.mjs
verification: {
  google: "YOUR_GSC_META_TOKEN",
  naver: "",
},
```

> ⚠️ The previously added `content="google00cc3ed18672ae2e"` value was just the HTML file name, not a meta tag token, so it was removed. You need to obtain and insert the real token.

### 3-3. Submit the sitemap

1. Search Console → **Indexing → Sitemaps**
2. Enter `sitemap.xml` → **Submit**
3. Check that the status changes to **Success** (usually a few hours to 2 days)

```
https://penguincut.com/sitemap.xml
```

### 3-4. Request indexing of key URLs

1. Enter `https://penguincut.com/` in **URL inspection** at the top → **Request indexing**
2. Request `/ko/`, `/ja/`, `/zh/`, `/es/`, `/fr/`, `/de/` the same way
3. There's a daily request limit, so it's fine to spread them over 2–3 days.

### 3-5. Check-in schedule after registering

- **After 3 days**: property verification, sitemap status, URL inspection results
- **After 1–2 weeks**: number of indexed pages, hreflang errors, Core Web Vitals
- **After 4 weeks**: search performance (impressions, clicks, average position)

---

## 4. Bing Webmaster Tools

1. Go to [Bing Webmaster Tools](https://www.bing.com/webmasters)
2. Choose **Import from Google Search Console** → import the `penguincut.com` property
3. If the sitemap isn't registered automatically, **Sitemaps** → submit `https://penguincut.com/sitemap.xml`
4. Submit the top 7 URLs in **URL Submission**

Bing also supports `IndexNow`. To automate later, send changed URLs to the IndexNow API after each deploy.

---

## 5. Naver Search Advisor

1. [Naver Search Advisor](https://searchadvisor.naver.com) → **Webmaster tools** → **Register site**
2. Enter `https://penguincut.com` as the site address
3. Choose an ownership verification method
   - **HTML file**: use `naverc564c14551f41fa5c23e164e5a6b5202.html` in `public/` (it must be the file issued when registering penguincut.com)
   - **Meta tag**: put the new token in `SITE.verification.naver` in `seo/content.mjs`, then `npm run seo` → redeploy
4. After verification, **Requests → Submit sitemap** → `https://penguincut.com/sitemap.xml`
5. Request crawling of the top URLs in **Requests → Web page collection**

> Naver weighs Korean pages (`/ko/`) heavily. Manage Korea-targeted keywords based on the copy in the `ko` pages.

---

## 6. Indexing policy and caveats

- **Index only the landing pages**: `/studio` is `noindex, follow`. Keep the app screens out of search results.
- **No automatic language redirects**: automatically sending users who typed a specific address to another language makes it hard for Google to index. Currently only language-switch links are provided.
- **Canonical points to itself**: each language page uses its own URL as canonical. Don't funnel everything to the English page.
- **Reciprocal hreflang**: all 7 pages must have the same hreflang set. When adding/removing pages, update both `LOCALES` and `HREFLANG_ALIASES` in `seo/content.mjs`.
- **sitemap lastmod**: when you materially change content, update the `SITE.contentUpdated` date and run `npm run seo`.
- **Duplicate content**: running the same sentences through machine translation for each language can lower quality ratings. For each language, at least polish the title, description, and FAQ so they read naturally.

---

## 7. Post-deployment technical checklist

```bash
# 1) Status codes
curl -sI https://penguincut.com/ | findstr /I "HTTP canonical"
curl -sI https://penguincut.com/ko/ | findstr /I "HTTP"
curl -sI https://penguincut.com/sitemap.xml | findstr /I "HTTP content-type"

# 2) robots.txt
curl -s https://penguincut.com/robots.txt

# 3) Check noindex
curl -s https://penguincut.com/studio | findstr /I "noindex"

# 4) sitemap index and actual URL count (index → sitemap-pages.xml)
curl -s https://penguincut.com/sitemap.xml
curl -s https://penguincut.com/sitemap-pages.xml | findstr /C "<loc>"
```

Additional checks in the browser:

- [ ] Google **Rich Results Test** — `https://penguincut.com/` (FAQ, SoftwareApplication)
- [ ] **PageSpeed Insights** — mobile/desktop (target LCP of 2.5 s or less)
- [ ] **hreflang Tags Generator/Validator** — reciprocal references across the 7 languages
- [ ] No horizontal scroll on mobile at 390px
- [ ] The language-switch dropdown goes to each language page
- [ ] Visiting `/#projects` goes to `/studio#projects`
- [ ] The OG image displays correctly in KakaoTalk/Slack/X previews

---

## 8. Content and backlink plan

Search visibility doesn't end with registration. We recommend running the following for 4–8 weeks.

### Weeks 1–2: lay the foundation
- Register with Search Console/Bing/Naver and submit sitemaps
- Request indexing of the top 7 URLs
- Fix landing page wording that doesn't match real search intent
- Reflect Korean long-tail keywords in the `ko` pages (e.g. "영상 하이라이트 자동 편집" — automatic video highlight editing, "AI 영상 편집 브라우저" — AI video editing in the browser)

### Weeks 3–4: expand content
- Consider adding landing pages per use case
  - `/use-cases/travel-video-highlights/`
  - `/use-cases/wedding-highlight-video/`
  - `/use-cases/sports-highlights/`
- Add real example videos, Before/After, and a 3–5 minute workflow explanation to each page
- Strengthen the FAQ based on real search questions (use People Also Ask)

### Weeks 5–8: external signals
- Upload 2–3 feature demos to YouTube (with a `https://penguincut.com` link in the description)
- Introduce it on Product Hunt, Reddit (r/videoediting, r/NewTubers), and Indie Hackers
- Share real results in travel/wedding/sports communities (avoid overly promotional posts)
- In Korea, 1–2 use-case posts on Naver Blog/Brunch

### Metrics
- GSC: impressions, clicks, CTR, average position, number of indexed pages
- Bing/Naver: incoming keywords and pages
- Site: `/studio` visits, conversion by language

---

## 9. Common problems

| Symptom | Cause/fix |
| --- | --- |
| Sitemap "Couldn't fetch" | Not deployed yet, or blocked by `robots.txt`/firewall. Confirm 200 with `curl -I` |
| "Indexed, but not selected canonical" | hreflang/canonical mismatch or duplicate content. Check that all 7 pages' canonical is their own URL |
| Page not indexed | Accidental `noindex`, missing from sitemap, too few internal links. URL inspection → live test |
| www gets indexed | The www → root redirect isn't set up in the Vercel domain settings |
| Horizontal scroll on mobile | A new section may be missing `min-width: 0`. Check at 390px |
| OG image not showing | Check that `og:image` is an absolute URL, 1200×630, PNG/JPEG, and publicly accessible |

---

## 10. Deploying after code changes

```bash
cd reportist-video
npm run seo      # index.html, public/{locale}/index.html, sitemap.xml, sitemap-pages.xml generated
npm run build    # generates dist/
```

`npm run dev` and `npm run build` run `seo` automatically via `predev`/`prebuild`.
Edit only `seo/content.mjs` for content, and `seo/template.mjs` for HTML structure, meta tags, and JSON-LD.
