import "dotenv/config";
import express  from "express";
import cors from "cors";
import helmet from "helmet";
import passport from "passport";
import "./config/passport.js";
import authRoutes from "./routes/auth.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import productRoutes from "./routes/product.routes.js";
import cartRoutes from "./routes/cart.routes.js";
import orderRoutes from "./routes/order.routes.js";
import profileRoutes from "./routes/profile.routes.js";
import providerRoutes from "./routes/provider.routes.js";
import serviceRoutes from "./routes/service.routes.js";
import bookingRoutes from "./routes/booking.routes.js";
import walletRoutes from "./routes/wallet.routes.js";
import notificationRoutes from "./routes/notification.routes.js";
import cookieParser from "cookie-parser";
import { frontendOrigin } from "./config/frontend.js";
const app = express();
app.set("trust proxy", 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
const configuredClientUrls = process.env.CLIENT_URL
  ?.split(",")
  .map(origin => origin.trim())
  .filter(Boolean) ?? [];
const clientUrls = [...new Set([
  ...configuredClientUrls,
  ...(frontendOrigin ? [frontendOrigin] : [])
])];
if (!configuredClientUrls.length && process.env.NODE_ENV !== "production") {
  if (!clientUrls.includes("http://localhost:5173")) {
    clientUrls.push("http://localhost:5173");
  }
}
if (!clientUrls.length) {
  throw new Error("CLIENT_URL or FRONTEND_URL must be configured in production.");
}
app.use(cors({ origin: clientUrls, credentials: true }));
app.use(express.json());
app.use(cookieParser());
app.use(passport.initialize());

app.get("/api/health", (_req, res) => {
  res.status(200).json({ ok: true });
});

app.use("/api/auth", authRoutes)
app.use("/api/profile", profileRoutes)
app.use("/api/admin", adminRoutes)
app.use("/api/product", productRoutes)
app.use("/api/cart",cartRoutes )
app.use("/api/orders", orderRoutes)
app.use("/api/providers", providerRoutes)
app.use("/api/services", serviceRoutes)
app.use("/api/bookings", bookingRoutes)
app.use("/api/wallet", walletRoutes)
app.use("/api/notifications", notificationRoutes)

app.use((error, req, res, next) => {
  if (req.path !== "/api/admin" && !req.path.startsWith("/api/admin/")) {
    return next(error)
  }

  const status = Number.isInteger(error.status) && error.status >= 400 ? error.status : 500
  const message = status === 400 ? "Invalid admin request body." : "Unable to process admin request."
  return res.status(status).json({ message })
})

export default app;