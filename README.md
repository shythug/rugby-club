# Gusii Warriors Rugby Club: website, shop and STK Push

## Structure
```
backend/  schema.sql, .env.example, src/{server.js, db.js, payments.js, routes/{public,shop,admin}.js}
frontend/ src/{App.jsx, api.js, components/{Navbar,Home,Matches,Squad,Shop,Club,Admin}.jsx}
```

## Setup
1. Database (MySQL 8+):
   `mysql -u root -p < backend/schema.sql`
   `mysql -u root -p -e "CREATE USER 'rugby'@'localhost' IDENTIFIED BY 'change_me'; GRANT ALL ON rugby_club.* TO 'rugby'@'localhost';"`
2. API: `cd backend && cp .env.example .env` (fill in values), then `npm install && npm run dev`  (port 4000)
3. Webhook for testing: `ngrok http 4000`, then set `CALLBACK_URL=https://<id>.ngrok-free.app/api/payments/webhook`
   (and `AIRTEL_CALLBACK_URL=.../api/payments/airtel-webhook`) in `.env`, and restart the API.
4. Frontend: `cd frontend && npm install && npm run dev`  (http://localhost:5173, proxies /api to :4000)
5. Admin: http://localhost:5173/admin, signing in with ADMIN_EMAIL / ADMIN_PASSWORD from `.env`.

## Payment safety
`settleOrder` in `backend/src/payments.js` runs in one transaction: lock order (`FOR UPDATE`), skip if not PENDING,
log the raw payload, decrement stock only where `stock_qty >= qty`, then mark PAID with the receipt.
If stock ran out between order and payment, stock changes roll back to a savepoint and the order becomes PAID_REVIEW for the club to resolve.
Prices and totals are always recalculated on the server.

## Uploads
Admins upload PNG/JPG images and MP4/WebM/MOV videos from any image or video field in /admin (players, sponsors, products, news, fixtures).
Files are saved to `backend/uploads/` (set `UPLOAD_DIR`, max size `MAX_UPLOAD_MB`, default 200) and served at `/uploads/...`.
Existing databases: run `mysql -u root -p < backend/migration_uploads.sql`, then `cd backend && npm install` to add `multer`.
Back up or mount `backend/uploads/` as a persistent volume in production.
