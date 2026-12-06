# RepTrack — Smart Gym Management

> Live app → **https://aryan-dev24.github.io/RepTrack/**

A fast, offline-capable gym management app. Works in any browser, syncs across devices via Firebase, and can be installed on Android/iOS as a PWA.

---

## Features

- 🏠 **Owner dashboard** — revenue, active members, pending payments, P&L
- ✅ **Check-in / Check-out** — one tap, no ID entry needed
- ➕ **Enroll members** — plans: Trial 7d, 1m, 3m, 6m, 1 year
- 💳 **Collect payments** — Cash, UPI QR, Card with receipt via WhatsApp
- 🔍 **Verify** — payment proof review
- 👥 **Members** — full profile, freeze, renew, delete
- 📊 **Reports** — revenue, attendance, expiry, pending
- 🧾 **Expenses** — track outgoings, salary, maintenance
- 🏋️ **Gear** — equipment register with condition tracking
- 🏷️ **Pricing** — per-plan prices + limited-time offers
- 🎨 **Poster generator** — fire/gold/diwali promo posters
- 🔒 **Role-based access** — Owner (PIN) vs Reception (open)
- ☁️ **Firebase sync** — real-time across all devices
- 📱 **PWA** — installable on Android & iOS home screen

---

## Tech Stack

| Layer | Tech |
|---|---|
| Frontend | Vanilla JS, single-page app |
| Build | Vite |
| Database | Firebase Firestore (real-time sync) |
| Deploy | GitHub Actions → GitHub Pages |
| Icons | Custom dumbbell favicon (SVG + ICO + PNG) |

---

## Local Development

```bash
npm install
npm run dev
# Open http://localhost:5173
```

## Deploy

Pushes to `main` auto-deploy to GitHub Pages via `.github/workflows/deploy.yml`.

Live URL: **https://aryan-dev24.github.io/RepTrack/**

---

## Firebase

Project: `reptrack-gym` on Firebase console.  
Data path: `gyms/{gymId}/data/state`  
Each gym gets a random `gymId` stored in localStorage — share it across staff devices so they all see the same data.


