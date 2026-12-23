import "dotenv/config";
import express from "express";
import cors from "cors";
import { toNodeHandler } from "better-auth/node";
import { connectDB } from "./config/db.js";
import { auth } from "./config/auth.js";
import { requireAuth } from "./middleware/authMiddleware.js";
import uploadRoutes from "./routes/uploadRoutes.js";
import stripeRoutes from "./routes/stripeRoutes.js";
import productRoutes from "./routes/productRoutes.js";
import orderRoutes from "./routes/orderRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";

const app = express();
const PORT = process.env.PORT || 8000;

const normalizeOrigin = (url) => (url ? url.trim().replace(/\/+$/, "") : "");

const allowedOrigins = [
  process.env.CLIENT_URL,
  "http://localhost:3000",
  "https://pizzahub-client-jade-five.vercel.app",
]
  .map(normalizeOrigin)
  .filter(Boolean);

const corsOptions = {
  origin: (origin, callback) => {
    const cleanOrigin = normalizeOrigin(origin);
    if (!cleanOrigin || allowedOrigins.includes(cleanOrigin)) {
      return callback(null, true);
    }
    return callback(new Error(`Not allowed by CORS: ${cleanOrigin}`));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
};

app.use(cors(corsOptions));
app.options("/{*splat}", cors(corsOptions));

// Better Auth Endpoints (/api/auth/*)
app.all("/api/auth/*splat", toNodeHandler(auth));

app.use(express.json());

// Initialize MongoDB Singleton & Indexes
connectDB()
  .then(async ({ db }) => {
    console.log("MongoDB connected successfully");
    await db.collection("payments").createIndex({ stripeSessionId: 1 }, { unique: true });
    await db.collection("products").createIndex({ status: 1, category: 1, createdAt: -1 });
    await db.collection("orders").createIndex({ customerId: 1, vendorId: 1, createdAt: -1 });
  })
  .catch((err) => console.error("MongoDB startup error:", err));

app.get("/api/health", async (req, res) => {
  try {
    await connectDB();
    res.json({ status: "ok", app: "PizzaHub Express Server" });
  } catch (err) {
    res.status(500).json({ status: "error", message: err.message });
  }
});

app.get("/api/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

app.use("/api/upload", uploadRoutes);
app.use("/api/stripe", stripeRoutes);
app.use("/api/products", productRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/admin", adminRoutes);

app.listen(PORT, () => {
  console.log(`PizzaHub Server running on http://localhost:${PORT}`);
});