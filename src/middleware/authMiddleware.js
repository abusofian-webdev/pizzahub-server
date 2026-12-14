import { fromNodeHeaders } from "better-auth/node";
import { ObjectId } from "mongodb";
import { auth } from "../config/auth.js";
import { connectDB } from "../config/db.js";

export async function requireAuth(req, res, next) {
  try {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (!session || !session.user) {
      return res.status(401).json({ message: "Unauthorized. Please log in." });
    }

    const { db } = await connectDB();
    const query = ObjectId.isValid(session.user.id)
      ? { $or: [{ _id: new ObjectId(session.user.id) }, { id: session.user.id }] }
      : { $or: [{ id: session.user.id }, { email: session.user.email }] };

    const dbUser = await db.collection("user").findOne(query);

    req.user = {
      ...session.user,
      id: dbUser?._id?.toString() || session.user.id,
      role: dbUser?.role || session.user.role || "user",
      premium: Boolean(dbUser?.premium),
    };
    req.session = session.session;

    next();
  } catch (error) {
    console.error("Auth Middleware Error:", error);
    res.status(401).json({ message: "Invalid or expired session." });
  }
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        message: `Access denied. Required role: ${allowedRoles.join(" or ")}`,
      });
    }
    next();
  };
}