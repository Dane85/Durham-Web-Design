# Durham Web Design - Official Agency Flagship

> Ultra-fast, bespoke web development and managed cloud hosting engineered for businesses across Durham Region, Ontario.

- 🚀 **Live Website**: [https://durhamweb.design](https://durhamweb.design) (also [https://www.durhamweb.design](https://www.durhamweb.design))
- 📜 **Proposal Closer**: [https://durhamweb.design/proposal/](https://durhamweb.design/proposal/)
- ⚡ **Free Speed Audit**: [https://durhamweb.design/audit](https://durhamweb.design/audit)
- 🔗 **Links Page (with QR code)**: [https://durhamweb.design/links/](https://durhamweb.design/links/)
- 📁 **Case Study (GMSRA)**: [https://durhamweb.design/work/gmsra/](https://durhamweb.design/work/gmsra/)
- 🥋 **Martial Arts Gyms (with demo)**: [https://durhamweb.design/martial-arts/](https://durhamweb.design/martial-arts/) (v2.3.0)
- 📊 **Teardown PDF Engine**: [https://durhamweb.design/teardowns/](https://durhamweb.design/teardowns/)
- 🖥️ **Operations HUD**: [https://ops.durhamweb.design](https://ops.durhamweb.design)

---
## ⚡ Overview

**Durham Web Design** is a high-converting digital agency landing page tailored for small and medium businesses in Durham Region (Oshawa, Whitby, Ajax, Pickering, Bowmanville, Courtice, and Brooklin).

Built on dedicated **Epic Expressions** cloud infrastructure (Hetzner Ashburn Node CPX 11 at `5.161.161.222`), this project delivers sub-second page performance (<0.6s GTA latency), zero dependency overhead, and transparent Canadian Dollar (CAD) pricing.

---

## 🛠️ Tech Stack & Architecture

- **Format:** Zero-dependency, standalone HTML5 / CSS3 / Vanilla JavaScript
- **Design System:** Light-first with a full dark theme (follows the OS setting, or the header toggle). Ink text on soft grey and white, a blue `--accent` (`#0369a1` light / `#38bdf8` dark) and the logo's cyan `#22d3ee` to blue `#2563eb` as gradient accents. Pill buttons, 22px cards. All tokens live at the top of `assets/css/site.css`; the full brand book is in `Epic Expressions/Design Systems/Durham Web Design`.
- **Typography:** `Bricolage Grotesque` (headings) & `Inter` (body), from Google Fonts
- **Branding:** Official circular glowing "DW" emblem (`assets/images/logo.png`) and browser favicon (`assets/images/favicon.png`)
- **Effects:** High-contrast responsive layout, glassmorphism (`backdrop-filter`), and CSS micro-interactions
- **Form Handling:** Web3Forms API integration for instant lead capture and proposal intake
- **Operations Dashboard:** Live server telemetry and multi-device cloud synchronization (`dashboard/`)

---

## 💰 Commercial Pricing Tiers (CAD, no HST charged)

When a price changes, change it everywhere in one go: `index.html`, `martial-arts/`, `proposal/`, `assistant/chat.php`, `ai/lib.php`, this list, the Stripe links and the Notion price list.

- **Local Starter:** $1,499.99 CAD setup + $49.99/mo CAD care
- **Growth Business:** $2,899.99 CAD setup + $129.99/mo CAD care *(Featured)*
- **Martial arts gym website:** $2,000 CAD to build + $129.99/mo CAD care, first three gyms only (`martial-arts/`)
- **Custom App / E-Commerce:** $4,999.99+ CAD setup + $249.99+/mo CAD care

---

## 🥋 Martial Arts Page (v2.3.0)

- `martial-arts/index.html` is the page for martial arts gym owners; it is linked from the home page menu ("Martial arts"). Its screenshots live in `martial-arts/img/`.
- `martial-arts/demo/` is a **copy** of the demo master in the Epic Expressions Drive folder (`Martial Arts Gym Demo/`). Change the master first, then copy it here again (leave out its `README.md`).
- The demo is a made-up gym with sample data. It saves only to the visitor's own browser (localStorage), makes no outside requests, and has no inline scripts, inline styles or inline handlers, so it fits the site's CSP. Every demo page carries `noindex, nofollow`, and the demo is not in `sitemap.xml`.

---

## 📱 Installable Apps (v2.5.0)

Chrome can install two separate apps from this site, each with its own window and icon.

| App | Installs from | Opens on | Manifest |
|---|---|---|---|
| **Durham Web Design** (blue DW circle) | `/` | `/` | `site.webmanifest` |
| **My tools** (orange, wrench) | `/ai/tools/qr/` or `/ai/tools/` | `/ai/tools/qr/`, the QR code for `/links` | `ai/tools/app.webmanifest` |

- **Install My tools first.** Its address sits inside the main app's, and once the main app is installed Chrome stops offering to install pages inside it.
- `/ai/tools/qr/` needs no password and holds nothing private. The sales tools are one tap below it, behind the same sign-in as before.
- `ai/tools/qr/sw.js` saves that one QR page for bad signal. It cannot reach `/ai/tools/` or any other page. After changing it, raise the `CACHE` version.
- Icons are in `assets/images/app/`. The DW icon is the official monogram, cropped.

---

## 🚀 Deployment Instructions

### 1. Git Workflow
```powershell
git add .
git commit -m "update message"
git push origin main
```

### 2. Live VPS Synchronization
The production server pulls `main` automatically every 15 minutes (cron line read on the server 2026-12-15). To manually trigger instant synchronization:
```powershell
ssh root@5.161.161.222 "git -C /var/www/durhamwebdesign pull origin main && nginx -s reload"
```
Or use the server deployment CLI directly:
```bash
deploy-site durham
```

---

© 2026 Durham Web Design. Powered by Epic Expressions cloud infrastructure.