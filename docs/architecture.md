# Sahulat Architecture

Sahulat is a full-stack service marketplace connecting customers with verified home and health service providers, backed by real-time notifications, role-based access control, and idempotent simulated wallet payments.

## System Architecture

```mermaid
flowchart LR
  User["Browser Client"] --> Vercel["Vercel: React + Vite Frontend"]
  Vercel -- "REST API (/api/*, JWT Bearer or httpOnly Cookie)" --> Render["Render: Node.js + Express 5 API (server.js)"]
  Vercel <-- "WebSocket / Socket.IO (JWT Handshake)" --> Socket["Socket.IO Server (initSocket)"]
  Render --- Socket
  Render -- "Mongoose ODM" --> Atlas[("MongoDB Atlas")]
  Render -- "File Uploads (Avatars & Provider Docs)" --> ImageKit["ImageKit Storage"]
  Render -. "Optional OAuth 2.0" .-> Google["Google OAuth"]
  VercelAPI["Vercel Serverless (api/index.js - REST only, no Socket.IO)"] -. "Alternative REST host" .-> Atlas
```

### Deployment Notes

- **Frontend (Vercel)**: Static React + Vite build (`frontend/vercel.json` rewrites SPA routes to `/index.html`). Uses `VITE_API_URL` for REST calls and `VITE_SOCKET_URL` (or `VITE_API_URL` origin fallback) for Socket.IO.
- **Backend (Render)**: Persistent Node.js server (`Backend/server.js`) runs Express 5 and attaches `Socket.IO` (`initSocket(server)`), keeping WebSocket rooms active.
- **Database (MongoDB Atlas)**: Stores collections for `user`, `service`, `provider_profile`, `booking`, `booking_status_history`, `payment`, `notification`, and `counter` (atomic sequences for `SH-YYYY-NNNN` and `RCP-YYYY-NNNN`).
- **Media & Document Storage (ImageKit)**: Uses `@imagekit/nodejs` (`IMAGEKIT_PRIVATE_KEY`) in `Backend/services/storage.service.js` for user avatars (`avatars/`) and provider verification documents (`provider-documents/`, up to 3 PDF/JPG/PNG files, 2 MB each). ImageKit is used instead of Cloudinary.

## Booking & Payment Sequence

```mermaid
sequenceDiagram
  actor Customer
  participant UI as "React Frontend"
  participant API as "Express API"
  participant DB as "MongoDB Atlas"
  participant IO as "Socket.IO"
  actor Provider as "Verified Provider"

  Customer->>UI: Select service, area, address, scheduledAt
  UI->>API: POST /api/bookings (JWT)
  API->>DB: Increment Counter & create Booking (Requested) + BookingStatusHistory
  API->>DB: Query verified providers matching category & area
  API->>DB: Create Notification documents
  API-->>IO: Emit booking:new & notification:new to user:<providerId>
  IO-->>Provider: Live toast & unread notification badge
  API-->>UI: 201 Created (trackingNumber SH-YYYY-NNNN)

  Provider->>UI: Accept job & advance status
  UI->>API: PATCH /api/bookings/:id/status (Accepted -> On the way -> In Progress -> Completed)
  API->>DB: Validate transition, update Booking & append BookingStatusHistory
  API-->>IO: Emit booking:status & notification:new to user:<customerId>
  IO-->>Customer: Live booking update

  Customer->>UI: Top up wallet & pay booking
  UI->>API: POST /api/wallet/topup (simulated PKR balance)
  UI->>API: POST /api/bookings/:id/pay (Header: Idempotency-Key)
  API->>DB: Check unique (customer, idempotencyKey) on Payment
  API->>DB: Debit walletBalance, mark booking paid, issue receipt RCP-YYYY-NNNN
  API-->>UI: 200 OK (payment, booking, walletBalance)
  Customer->>UI: View receipt (GET /api/bookings/:id/receipt)
```
