# Parkline - Smart Parking Management System

A complete MERN-style smart parking application with real MongoDB data, JWT authentication, role-based admin operations, time-window availability, and reservation management.

## Features

- Registration, login, profile restoration, and protected routes; JWTs are sent as Bearer tokens from browser storage, and rejected sessions are cleared
- Parking facility and slot discovery with vehicle-type filters
- Real interval-based availability across confirmed reservations
- Booking selection, confirmation, references, and cancellation
- User booking history and next-reservation dashboard
- Account and password settings, saved vehicles, favorite facilities, and in-app notifications
- Facility amenities and accessible-parking details
- Admin facility, slot, booking, and user-role management
- Booking receipts through the browser print dialog and admin reservation CSV export
- Responsive premium UI with a CSS-rendered parking garage visual

## Architecture

```text
client/
  React/Vite UI
  AuthContext and API service
  Router-protected user and admin pages

server/
  Express routes and middleware
  Mongoose models
  Controllers and booking service
  Centralized HTTP error handling
```

### Booking safety

Availability uses interval overlap checking:

```text
existing.start < requested.end AND existing.end > requested.start
```

Booking creation also acquires a short-lived atomic lock on the selected parking slot. This serializes concurrent requests even on standalone MongoDB deployments. Atlas/replica-set deployments can additionally use MongoDB transactions for stronger database-level atomic workflows.

## Database relationships

- `User -> Booking` is one-to-many.
- `ParkingLot -> ParkingSlot` is one-to-many.
- `ParkingSlot -> Booking` is one-to-many.
- `Booking` stores the user and parking slot ObjectIds plus status and a unique booking reference.

## Setup

### 1. Backend

```bash
cd server
npm install
cp .env.example .env
```

Set `MONGO_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CLIENT_URL`, `PORT`, and `NODE_ENV` in `server/.env`. Use a unique random `JWT_SECRET` of at least 32 characters. Keep `.env` local; never commit or share it.

```bash
npm run dev
```

Backend health:

```text
http://localhost:5000/api/health
```

### 2. Frontend

```bash
cd client
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:5173`.

`VITE_API_URL` must be the backend API base URL including `/api` (for example, `http://localhost:5000/api`). Development falls back to that local URL when the variable is absent; production builds must set `VITE_API_URL`. The browser does not use cookies for authentication: it stores the JWT in `localStorage` and sends it in the `Authorization: Bearer` header. Set the backend `CLIENT_URL` to the exact frontend origin so CORS allows the browser requests.

## Safe demo data

The database starts empty. Use the opt-in demo seed to add clearly marked parking facilities and slots:

```bash
cd server
npm run seed:demo
```

The seed creates only records marked as demo data, does not create or modify users, and is repeatable. It does not delete existing real parking records.

To remove demo facilities and slots safely:

```bash
cd server
npm run seed:demo:undo
```

The undo operation removes only records marked `demoData: true`. It refuses to remove demo slots that still have bookings, so existing reservations are never deleted or orphaned.

## End-to-end QA

The integration suite creates a temporary QA account and facility, makes test bookings, and deletes only records linked to that unique QA account/facility. It requires a working MongoDB connection and seeded demo facilities, and it writes to the database in `server/.env`; use a disposable/staging database whenever possible. It will not run without the explicit confirmation flag:

```bash
cd server
npm run test:integration -- --confirm-demo-db
```

The suite checks authentication and role enforcement, demo-facility availability and vehicle filters, admin facility/slot lifecycle, booking history and cancellation, invalid/conflicting requests, rate limiting, and simultaneous same-slot requests. It reports its own results and cleans up its test records in a `finally` block. Do not interrupt the process while it is running; inspect the database for `[QA]` facilities or `qa-integration-` accounts if the process is forcibly stopped. Existing accounts, facilities, slots, and bookings are not selected for cleanup.

## API endpoints

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | Public | Create account |
| POST | `/api/auth/login` | Public | Sign in |
| GET | `/api/auth/me` | Protected | Get profile |
| PATCH | `/api/auth/me` | Protected | Update profile or password |
| POST | `/api/auth/me/vehicles` | Protected | Add a saved vehicle |
| PATCH | `/api/auth/me/vehicles/:vehicleId` | Protected | Update a saved vehicle |
| DELETE | `/api/auth/me/vehicles/:vehicleId` | Protected | Remove a saved vehicle |
| GET | `/api/auth/me/favorites` | Protected | List favorite facilities |
| POST | `/api/auth/me/favorites/:lotId` | Protected | Save a facility |
| DELETE | `/api/auth/me/favorites/:lotId` | Protected | Remove a favorite |
| GET | `/api/auth/me/notifications` | Protected | List in-app notifications |
| PATCH | `/api/auth/me/notifications/:notificationId/read` | Protected | Mark a notification read |
| GET | `/api/parking/lots` | Public | Search/list facilities |
| GET | `/api/parking/admin/lots` | Admin | List active and inactive facilities and slots |
| GET | `/api/parking/lots/:id` | Public | Facility details |
| GET | `/api/parking/lots/:lotId/slots` | Public | Check available slots for a time window |
| POST | `/api/parking/lots` | Admin | Create facility |
| PATCH | `/api/parking/lots/:id` | Admin | Update facility |
| DELETE | `/api/parking/lots/:id` | Admin | Deactivate facility |
| POST | `/api/parking/lots/:lotId/slots` | Admin | Create slot |
| PATCH | `/api/parking/slots/:slotId` | Admin | Update/reactivate slot |
| DELETE | `/api/parking/slots/:slotId` | Admin | Deactivate slot |
| POST | `/api/bookings` | Protected | Create booking |
| GET | `/api/bookings` | Protected | User booking history |
| GET | `/api/bookings/:id` | Protected owner/admin | Booking details |
| PATCH | `/api/bookings/:id/cancel` | Protected | Cancel eligible booking |
| GET | `/api/bookings/admin/all` | Admin | List all bookings |
| PATCH | `/api/bookings/:id/status` | Admin | Change confirmed booking status |
| GET | `/api/admin/users` | Admin | Search and list users |
| PATCH | `/api/admin/users/:userId/role` | Admin | Change a user's role |

## Testing

### Backend

```bash
cd server
npm test
node --check server.js
node --check scripts/seed-demo.js
node --check scripts/qa-integration.js
```

The integration suite above is separate from `npm test` because it writes temporary records.

### Frontend

```bash
cd client
npm run lint
npm run build
```

### Latest verification record

Checks actually run for this completion:

- Backend unit tests: 9 passed.
- Opt-in API integration suite: passed 161 assertions across 3 seeded demo facilities, including profile/password, vehicles, favorites, notifications, role revocation, availability, inactive inventory, and booking lifecycle.
- Concurrent conflicting bookings returned one 201 and one 409.
- Backend JavaScript syntax checks: passed for the server, demo seed script, and integration test script.
- Frontend ESLint and production build: passed.
- Integration suite reported MongoDB connected and completed its cleanup successfully.
- Browser QA: desktop landing/discovery, mobile navigation at 375px with no horizontal overflow, vehicle/accessibility filters, no-results state, registration, booking/reference, dashboard/history, receipt view, cancellation/availability restoration, vehicle management, favorites, and notifications. The temporary UI QA account and booking were removed.

The app has not been deployed to a hosting provider. Hosting configuration and final live-host verification remain outstanding.

## Initial administrator provisioning

Provision the first administrator without repository credentials:

```bash
cd server
INITIAL_ADMIN_NAME="Parkline Admin" INITIAL_ADMIN_EMAIL="admin@example.com" INITIAL_ADMIN_PASSWORD="replace-with-a-strong-password" npm run admin:provision
```

The command creates the account only in the database configured by `MONGO_URI`, or grants administrator role to an existing account with that email. Use a strong password and remove secret environment values after execution.

## Manual demo flow

1. Register a user and sign in.
2. Open Find parking; filter by vehicle, accessibility, and time, then inspect facility amenities and live availability.
3. Choose an available slot and complete the reservation.
4. Save the booking reference and review the reservation in My activity; print the receipt or cancel the booking.
5. In Account, update profile details, manage saved vehicles and favorites, and read booking notifications.
6. For admin operations, provision an administrator through a controlled database/admin process, then sign in and open Operations to manage inventory, bookings, users, and CSV export.

## Deployment

These are deployment instructions, not a claim that the app has been deployed. Do not use the development database for production.

### 1. MongoDB Atlas

1. Create a production cluster and a dedicated database such as `smart_parking`.
2. Create a database user with only the permissions the app needs for that database. Do not reuse a personal Atlas account.
3. Configure Atlas Network Access for the backend host's outbound IPs. Avoid opening access to `0.0.0.0/0` unless the host requires it and you understand the exposure.
4. Copy the Atlas connection string into the backend host's secret environment configuration as `MONGO_URI`. Do not put it in frontend variables, source files, screenshots, or logs.
5. Seed production only if you intentionally want demo facilities there. Prefer seeding a staging database and verify the production dataset separately.

### 2. Backend host (Render, Railway, Fly.io, or equivalent)

1. Create a Node service with the repository's `server` directory as its root (or configure the host's build/start commands to run there).
2. Install dependencies with `npm install`; start with `npm start`.
3. Configure these server-side environment variables in the host dashboard:
   - `NODE_ENV=production`
   - `MONGO_URI` — Atlas connection string
   - `JWT_SECRET` — unique, random, at least 32 characters; use the host's secret generator
   - `JWT_EXPIRES_IN=7d` (or your chosen duration)
   - `CLIENT_URL` — exact deployed frontend origin, including `https://`; comma-separate additional trusted origins
   - `PORT` — set only if required by the host; the service reads its assigned `PORT`
4. Never set secrets in the repository or expose them as `VITE_*` variables.
5. Configure the host's health check to `GET /api/health`. It returns 200 only while MongoDB is connected and 503 when it is not ready.

### 3. Frontend host (Netlify, Vercel, or equivalent)

1. Create a static-site deployment with `client` as the root directory, install command `npm install`, build command `npm run build`, and publish directory `dist`.
2. Set `VITE_API_URL` in the frontend host's build environment to the full backend API base URL, for example `https://your-backend.example.com/api`. This value is public and must contain no credentials.
3. The included `client/public/_redirects` provides the Netlify SPA fallback. On other hosts, add the provider's equivalent rewrite so deep links serve `/index.html`.
4. Deploy over HTTPS and set the backend `CLIENT_URL` to the final frontend origin. Redeploy the backend if the frontend domain changes.

### 4. Final deployment checks

1. Confirm the backend health endpoint reports `{"success":true,"database":"connected"}`.
2. Confirm an unconfigured origin does not receive a CORS allow-origin response and the deployed frontend origin does.
3. Register a non-admin test account, exercise browse/book/cancel/history against staging, and verify cancellations release availability.
4. Create an admin through a controlled database/admin process; never expose a public role-promotion endpoint.
5. Check backend logs for connection and startup errors. Do not log request passwords, `JWT_SECRET`, or `MONGO_URI`.
6. Configure HTTPS, backups, least-privilege database access, and monitoring before accepting real reservations.

## Known limitations

- No payment gateway or in-person parking hardware integration.
- No pricing model, map provider, or revenue analytics is configured; the interface does not invent these values.
- The hero and interactive slot layout use CSS perspective rather than WebGL. Slot states come from availability responses and remain usable as a 2D grid.
- Notifications are in-app only; email and SMS delivery are not configured.
- Receipt printing relies on the browser's print / Save as PDF flow rather than a server-generated PDF.
- Admin role changes are protected, but a persistent admin activity log is not implemented.
- Slot locks expire after 30 seconds; crashed requests release their lock automatically after expiry.
- Background completion of past bookings is not automatic; booking status can be changed by an admin.
