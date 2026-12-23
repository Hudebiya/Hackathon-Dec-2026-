# Sahulat — Verified Home & Health Services on Demand

Built for **FemHack 2026**, **Sahulat** is a role-based service booking platform connecting customers with verified home and health service professionals, complete with real-time Socket.IO updates, provider verification workflows, simulated idempotent wallet payments, and an administrative analytics console.

See [docs/architecture.md](docs/architecture.md) for system and sequence diagrams, and [docs/Sahulat.postman_collection.json](docs/Sahulat.postman_collection.json) for the Postman API collection.

## Try the Demo

1. Sign in as a customer and create a service booking.
2. In an incognito window, sign in as the verified provider and accept the matching request.
3. Use the booking chat, then advance the booking status from the provider account.
4. Sign in as the customer again and pay from the booking page using the simulated wallet. Top up the wallet first if needed.

---

## Tech Stack

- **Frontend**: React 19, Vite 8, React Router 7, Tailwind CSS 4, Axios, Socket.IO Client, Lucide React
- **Backend**: Node.js (ESM), Express 5, Mongoose 9 (MongoDB Atlas), JSON Web Tokens (`jsonwebtoken`), `bcryptjs`, Passport (`passport-google-oauth20`), Helmet, Multer, Socket.IO 4
- **Media & Document Storage**: ImageKit (`@imagekit/nodejs`) — used for user avatars and provider verification documents instead of Cloudinary
- **Testing**: Built-in Node test runner for the backend; Vitest and React Testing Library for the frontend

---

## Local Setup (Windows CMD)

### 1. Backend

```cmd
cd Backend
copy .env.example .env
npm install
```

Configure the environment variables in `Backend\.env` (see below), then seed services and role accounts and start the server:

```cmd
npm run seed:sahulat
npm start
```

Run backend unit tests:

```cmd
npm test
```

### 2. Frontend

```cmd
cd frontend
copy .env.example .env
npm install
npm run dev
```

Run frontend tests once (Vitest, no watch mode):

```cmd
npm test
```

Build for production:

```cmd
npm run build
```

Page components are loaded on demand with `React.lazy` and `Suspense` for route-level code splitting.

---

## Environment Variables (Names Only)

### Backend (`Backend/.env`)

- `NODE_ENV` — Runtime environment (`development` or `production`)
- `PORT` — HTTP & Socket.IO server port (default `3000`)
- `MONGODB_URI` — MongoDB connection string
- `JWT_SECRET_KEY` — Secret for signing and verifying JWTs (REST and Socket.IO)
- `ALLOWED_SIGNUP_ROLES` — Comma-separated allowed self-signup roles (defaults to `customer,provider`)
- `ADMIN_INVITE_CODE` — Required invite code when registering with `role: "admin"`
- `CLIENT_URL` — Comma-separated allowed CORS origins for Express and Socket.IO
- `FRONTEND_URL` — Frontend base URL used for CORS and OAuth callback redirects
- `GOOGLE_CLIENT_ID` — Optional Google OAuth client ID
- `GOOGLE_CLIENT_SECRET` — Optional Google OAuth client secret
- `GOOGLE_CALLBACK_URL` — Optional Google OAuth callback URL (must be a valid absolute URL when set)
- `IMAGEKIT_PRIVATE_KEY` — Private key for ImageKit uploads (avatars and provider documents)
- `SEED_CUSTOMER_NAME` — Display name for seeded customer (defaults to `Sahulat Customer` in `seedSahulat.js`)
- `SEED_CUSTOMER_EMAIL` — Email for seeded customer (defaults to `customer@sahulat.local`)
- `SEED_CUSTOMER_PASSWORD` — **Required** password for `npm run seed:sahulat`
- `SEED_PROVIDER_NAME` — Display name for seeded provider (defaults to `Sahulat Provider`)
- `SEED_PROVIDER_EMAIL` — Email for seeded provider (defaults to `provider@sahulat.local`)
- `SEED_PROVIDER_PASSWORD` — **Required** password for `npm run seed:sahulat`
- `SEED_ADMIN_NAME` — Display name for seeded admin (defaults to `Sahulat Admin`, required for `npm run seed:admin`)
- `SEED_ADMIN_EMAIL` — Email for seeded admin (defaults to `admin@sahulat.local` in `seedSahulat.js`, required for `npm run seed:admin`)
- `SEED_ADMIN_PASSWORD` — **Required** password for `npm run seed:sahulat` and `npm run seed:admin`

### Frontend (`frontend/.env`)

- `VITE_API_URL` — Backend REST API base URL (e.g. `http://localhost:3000/api`)
- `VITE_SOCKET_URL` — Persistent Socket.IO server origin; if omitted, derived from `VITE_API_URL`
- `VITE_DEMO_MODE` — Set to `true` only to enable demo quick-fill mode on the login screen (`false` by default)

---

## Seeding Accounts & Services

`Backend/scripts/seedSahulat.js` idempotently seeds 8 default services (4 `home`, 4 `health`) plus one account per role (`customer`, verified `provider`, and `admin`). All passwords must be supplied via environment variables (`SEED_CUSTOMER_PASSWORD`, `SEED_PROVIDER_PASSWORD`, `SEED_ADMIN_PASSWORD`); if any required password or `MONGODB_URI` is missing, the script exits with an error without modifying the database.

```cmd
cd Backend
npm run seed:sahulat
```

Seeded role emails:

| Role | Email | Notes |
| --- | --- | --- |
| Customer | `customer@sahulat.local` | Default `SEED_CUSTOMER_EMAIL` in `seedSahulat.js`; password from `SEED_CUSTOMER_PASSWORD` |
| Provider | `provider@sahulat.local` | Default `SEED_PROVIDER_EMAIL` in `seedSahulat.js` (profile seeded as `verified`); password from `SEED_PROVIDER_PASSWORD` |
| Admin | `adminportal@gmail.com` | Configured admin login email in `frontend/src/config/brand.js` (set `SEED_ADMIN_EMAIL=adminportal@gmail.com` when seeding; `seedSahulat.js` defaults `SEED_ADMIN_EMAIL` to `admin@sahulat.local`); password from `SEED_ADMIN_PASSWORD` |

---

## REST API Reference

Base path: `/api` (protected routes accept `Authorization: Bearer <token>` or the `token` httpOnly cookie).

| Method | Path | Allowed Role(s) | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Health check (`{ ok: true }`) |
| `POST` | `/api/auth/register` | Public | Register account (`customer`, `provider`, or `admin` with `ADMIN_INVITE_CODE`) |
| `POST` | `/api/auth/login` | Public | Authenticate with email/username & password, issue JWT |
| `GET` | `/api/auth/me` | Authenticated | Return current user session |
| `POST` | `/api/auth/logout` | Public | Clear auth cookie |
| `GET` | `/api/auth/google` | Public | Start Google OAuth 2.0 flow |
| `GET` | `/api/auth/google/callback` | Public | Google OAuth callback; redirects to `/auth/callback#token=...` |
| `GET` | `/api/profile` | Authenticated | Get user profile |
| `PATCH` | `/api/profile` | Authenticated | Update name, phone, location, bio |
| `POST` | `/api/profile/avatar` | Authenticated | Upload profile avatar to ImageKit |
| `DELETE` | `/api/profile/avatar` | Authenticated | Clear profile avatar |
| `PATCH` | `/api/profile/password` | Authenticated | Change password |
| `GET` | `/api/services` | Public | List active services (supports `category`, `q`) |
| `POST` | `/api/services` | `admin` | Create a service |
| `PATCH` | `/api/services/:id` | `admin` | Update service fields or active status |
| `GET` | `/api/providers/verified` | Public | List verified providers (supports `category`, `area`) |
| `GET` | `/api/providers/me` | `provider` | Get current provider's application/profile |
| `POST` | `/api/providers/apply` | `provider` | Submit or resubmit provider verification profile & up to 3 documents (ImageKit) |
| `POST` | `/api/bookings` | `customer` | Create a booking (`Requested`, tracking number `SH-YYYY-NNNN`) |
| `GET` | `/api/bookings` | `customer`, `provider`, `admin` | List role-scoped bookings (supports `q`, `status`, `category`, `area`, `page`, `limit`) |
| `GET` | `/api/bookings/:id` | `customer` (owner), `provider` (assigned), `admin` | Get booking details |
| `PATCH` | `/api/bookings/:id/status` | `customer`, `provider`, `admin` | Transition booking status and record `BookingStatusHistory` |
| `GET` | `/api/bookings/:id/history` | `customer` (owner), `provider` (assigned), `admin` | Get append-only booking status history |
| `GET` | `/api/bookings/:id/messages` | `customer` (owner), `provider` (assigned) | Read booking chat messages |
| `POST` | `/api/bookings/:id/messages` | `customer` (owner), `provider` (assigned) | Send a booking chat message (up to 1,000 characters) |
| `POST` | `/api/bookings/:id/pay` | `customer` (owner) | Pay for booking from simulated wallet (requires `Idempotency-Key` header) |
| `GET` | `/api/bookings/:id/receipt` | `customer` (owner), `admin` | Fetch payment receipt (`RCP-YYYY-NNNN`) for a paid booking |
| `GET` | `/api/wallet` | Authenticated | Get simulated wallet balance and recent payments |
| `POST` | `/api/wallet/topup` | Authenticated | Add simulated PKR funds to wallet (max 50,000 per request; requires `Idempotency-Key`) |
| `GET` | `/api/notifications` | Authenticated | List paginated notifications and unread count |
| `GET` | `/api/notifications/unread-count` | Authenticated | Get unread notification count |
| `PATCH` | `/api/notifications/read-all` | Authenticated | Mark all user notifications as read |
| `PATCH` | `/api/notifications/:id/read` | Authenticated (owner) | Mark one notification as read |
| `GET` | `/api/admin/stats` | `admin` | Dashboard counts, revenue totals, provider & booking breakdowns |
| `GET` | `/api/admin/bookings` | `admin` | Search/filter bookings (`q`, `status`, `category`, `area`, `from`, `to`, `page`, `limit`) |
| `GET` | `/api/admin/users` | `admin` | Search/filter users (`search`, `role`, `page`, `limit`) |
| `POST` | `/api/admin/users` | `admin` | Create user account |
| `PATCH` | `/api/admin/users/:id/role` | `admin` | Change user role (protects last admin) |
| `DELETE` | `/api/admin/users/:id` | `admin` | Delete user account (protects last admin) |
| `GET` | `/api/admin/providers` | `admin` | List provider applications (supports `status`) |
| `PATCH` | `/api/admin/providers/:id/verify` | `admin` | Verify provider application |
| `PATCH` | `/api/admin/providers/:id/reject` | `admin` | Reject provider application with reason |
| `GET` | `/api/admin/services` | `admin` | List all services (active and inactive) |
| `POST` | `/api/admin/services` | `admin` | Create service |
| `PATCH` | `/api/admin/services/:id` | `admin` | Update service |

*(Legacy starter routes `/api/product`, `/api/cart`, and `/api/orders` also remain mounted in `Backend/src/app.js`.)*

---

## Socket.IO Events & Authentication

- **Handshake Auth**: `SocketProvider` connects with `io(origin, { auth: { token }, withCredentials: true })`. `Backend/src/socket/index.js` verifies `socket.handshake.auth.token` (or `Authorization: Bearer <token>`) using `JWT_SECRET_KEY`.
- **Rooms**: On connection, each socket joins `user:<userId>`. Sockets with normalized role `provider` also join `role:provider`.

| Event | Direction | Target Room | Trigger & Payload Summary |
| --- | --- | --- | --- |
| `booking:new` | Server → Client | `user:<providerUserId>` | Emitted when a booking is created, to verified providers matching `category` and `area` (`{ booking }`) |
| `booking:status` | Server → Client | `user:<customerId>`, `user:<providerId>` | Emitted when a booking transitions status (`{ bookingId, trackingNumber, previousStatus, status, booking }`) |
| `message:new` | Server → Client | `user:<customerId>`, `user:<providerId>` | Emitted to both booking participants when a chat message is sent (`{ bookingId, message }`) |
| `notification:new` | Server → Client | `user:<userId>` | Emitted when a `Notification` document is created (`{ notification }`) |

---

## Key Domain Workflows

- **Booking Lifecycle & Statuses**: Valid statuses are `Requested`, `Accepted`, `On the way`, `In Progress`, `Completed`, and `Cancelled`. Verified providers matching the booking's `category` and `area` can accept an unassigned `Requested` booking and advance it sequentially (`Accepted → On the way → In Progress → Completed`). Customers (owners) and admins may cancel only from `Requested` or `Accepted`. Every transition appends an immutable entry to `BookingStatusHistory`.
- **Booking Chat**: The booking customer and assigned provider can read and exchange messages through `GET` and `POST /api/bookings/:id/messages`; unrelated users and admins cannot access the chat. The `message:new` event is sent to both participants. Chat history remains readable after a booking closes, but sending is disabled once its status is `Completed` or `Cancelled`, when the frontend shows the chat as read-only.
- **Wallet Idempotency (`Idempotency-Key`)**: `POST /api/wallet/topup` requires an `Idempotency-Key` request header. `WalletTopup` enforces a unique compound index `{ user: 1, idempotencyKey: 1 }`; retrying with the same key for the same user returns the recorded top-up amount and balance without crediting the wallet again. Use a new key for each new top-up. `POST /api/bookings/:id/pay` also requires the header and uses a unique `{ customer: 1, idempotencyKey: 1 }` payment index. Reusing the same key for the same booking does not debit `walletBalance` twice; reusing it for another booking returns `409`. Payment retries return the recorded result (`200`); an initial insufficient-balance attempt returns `402`.
- **MongoDB Transactions**: Booking status changes, wallet top-ups, and booking payments run in MongoDB transactions. Use a transaction-capable MongoDB deployment (a replica set is required; standalone deployments are unsupported).
- **Admin Invite Code Signup**: `POST /api/auth/register` normally constrains roles to `ALLOWED_SIGNUP_ROLES` (`customer`, `provider`, falling back to `customer` for disallowed values). When `role: "admin"` is requested, a missing or empty `inviteCode` falls back to the customer role. A non-empty code that does not match `ADMIN_INVITE_CODE` returns `403`; a valid code creates an admin account.
- **Provider Verification Flow**: Providers apply via `POST /api/providers/apply` with categories (`home`, `health`), service areas, bio, and up to 3 documents (PDF/JPG/PNG, max 2 MB each uploaded to ImageKit). Applications start as `pending` until an admin calls `PATCH /api/admin/providers/:id/verify` (`verified`) or `PATCH /api/admin/providers/:id/reject` (`rejected` with `reason`). Only `verified` providers appear publicly or can view/accept open requests.

---

## Known Limitations

- **Socket.IO Hosting**: Real-time Socket.IO events require a persistent HTTP server (`Backend/server.js`) on a non-serverless host such as Render. When `Backend/api/index.js` is run as a Vercel serverless function, REST routes work but Socket.IO is not initialized (`safeEmitToUser` no-ops).
- **Simulated Payments Only**: Wallet top-ups (`POST /api/wallet/topup`, capped at PKR 50,000 per call) and booking payments/receipts are simulated in MongoDB with no external payment gateway.
- **Free-Tier Cold Starts**: Hosting on free tiers (Render, Vercel, MongoDB Atlas) can introduce cold-start latency on initial requests after idle periods.
- **No Automatic Polling Fallback**: When Socket.IO is disconnected or hosted on serverless, the frontend does not run automatic background polling; pages fetch on mount/navigation and `ProviderJobs` provides a manual Refresh button.

---

## AI Tools & Pre-Existing Work Attribution

- **AI Tools Used**: GitHub Copilot, Antigravity, and Claude were used to assist with implementation, test authoring, and documentation.
- **Pre-Existing Starter Work**: The repository built on an existing portal starter containing the authentication & Google OAuth flow, light/dark glassmorphic theme & dashboard layout shell, user profile & avatar management, admin user management (`/admin/users`), legacy product/cart/order routes, and Vercel configuration (`vercel.json`).
