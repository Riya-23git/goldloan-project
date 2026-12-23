# Gold Loan Project

- `backend/` – Node.js / Express API (MariaDB)
- `frontend/` – React + Vite app

## Run locally

```bash
cd backend && cp .env.example .env   # fill in DB and secret values
npm install && node migrations/run.js && npm run dev

cd frontend && cp .env.example .env
npm install && npm start
```
