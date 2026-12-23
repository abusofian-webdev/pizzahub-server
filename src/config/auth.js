import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { connectDB } from "./db.js";

const { db } = await connectDB();

const normalizeOrigin = (url) => (url ? url.trim().replace(/\/+$/, "") : "");

const allowedOrigins = [
  process.env.CLIENT_URL,
  "http://localhost:3000",
  "https://pizzahub-client-jade-five.vercel.app",
]
  .map(normalizeOrigin)
  .filter(Boolean);

export const auth = betterAuth({
  database: mongodbAdapter(db),
  baseURL: normalizeOrigin(process.env.BETTER_AUTH_URL) || "http://localhost:8000",
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: allowedOrigins,
  emailAndPassword: {
    enabled: true,
  },
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    },
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        defaultValue: "user",
        input: true,
      },
      premium: {
        type: "boolean",
        defaultValue: false,
        input: false,
      },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const safeRole = user.role === "vendor" ? "vendor" : "user";
          return {
            data: {
              ...user,
              role: safeRole,
              premium: false,
            },
          };
        },
      },
    },
  },
  advanced: {
    defaultCookieAttributes: {
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
      secure: process.env.NODE_ENV === "production",
    },
  },
});