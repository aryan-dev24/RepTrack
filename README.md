# Plateline — Gym Management System

## Quick Start

```bash
npm install
npm start
# Open http://localhost:3000
```

## Features

- Member join form with plans (Trial 7d, 1m, 3m, 6m, 1 year)
- One-tap Check-In / Check-Out (no ID entry needed)
- Daily 11 PM owner report (WhatsApp)
- 9 AM membership expiry reminders to members
- 8 AM birthday wishes
- Payment records with WhatsApp receipts
- Member portal (login by phone)
- Lead tracker
- Expenses & salary tracking
- Equipment / locker register
- Revenue & peak-hour charts
- Excel export at `/api/export.xlsx`

## Configuration (.env file)

Create a `.env` file in the project root:

```
PORT=3000

# WhatsApp Cloud API (Meta)
WA_TOKEN=your_access_token_here
WA_PHONE_ID=your_phone_number_id_here

# Optional: protect the API with a secret key
APP_KEY=your_secret_key
```

Without `WA_TOKEN`, all messages are written to `data/outbox.json` (dry run).

## WhatsApp Setup (Meta Cloud API)

1. Go to https://developers.facebook.com and create an App (Business type)
2. Add the WhatsApp product
3. Get your **Phone Number ID** and generate a **temporary access token** (or set up a permanent system user token)
4. For production, create approved message templates in the Meta Business Manager
5. Set `WA_TOKEN` and `WA_PHONE_ID` in your `.env`

## Data

All data is stored in `data/db.json`. The browser version uses `localStorage` (data lives in the browser).

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/` | Web app |
| GET | `/api/state` | Get full state |
| POST | `/api/state` | Replace full state |
| GET | `/api/export.xlsx` | Download Excel |
| POST | `/api/report` | Trigger owner report now |

Add `x-app-key: your_key` header if `APP_KEY` is set.
