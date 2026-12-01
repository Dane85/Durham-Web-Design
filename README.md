# Durham Web Design - Official Agency Flagship

> Ultra-fast, bespoke web development and managed Canadian cloud hosting engineered for businesses across Durham Region, Ontario.

- 🚀 **Live Website**: [https://durhamweb.design](https://durhamweb.design) (also [https://www.durhamweb.design](https://www.durhamweb.design))
- 📜 **Proposal Closer**: [https://durhamweb.design/proposal/](https://durhamweb.design/proposal/)
- ⚡ **Free Speed Audit**: [https://durhamweb.design/audit](https://durhamweb.design/audit)
- 📁 **Case Study (GMSRA)**: [https://durhamweb.design/work/gmsra/](https://durhamweb.design/work/gmsra/)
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

## 💰 Commercial Pricing Tiers (CAD + Ontario HST)

- **Local Starter:** $1,499.99 CAD setup + $49.99/mo CAD care
- **Growth Business:** $2,899.99 CAD setup + $129.99/mo CAD care *(Featured)*
- **Custom App / E-Commerce:** $4,999.99+ CAD setup + $249.99+/mo CAD care
- **AI website assistant (add-on, new Nov 30 2026):** from $749.99 CAD setup + from $79.99/mo CAD. Advertised on the home page (`#ai`); no live assistant is deployed yet.

---

## 🚀 Deployment Instructions

### 1. Git Workflow
```powershell
git add .
git commit -m "update message"
git push origin main
```

### 2. Live VPS Synchronization
The production server polls changes automatically every 2 minutes. To manually trigger instant synchronization:
```powershell
ssh root@5.161.161.222 "git -C /var/www/durhamwebdesign pull origin main && nginx -s reload"
```
Or use the server deployment CLI directly:
```bash
deploy-site durham
```

---

© 2026 Durham Web Design. Powered by Epic Expressions cloud infrastructure.