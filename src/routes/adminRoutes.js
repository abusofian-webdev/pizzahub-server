import express from "express";
import { ObjectId } from "mongodb";
import { connectDB } from "../config/db.js";
import { requireAuth, requireRole } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(requireAuth, requireRole("admin"));

router.get("/stats", async (req, res) => {
  try {
    const { db } = await connectDB();
    const usersCol = db.collection("user");
    const productsCol = db.collection("products");
    const ordersCol = db.collection("orders");

    const [
      totalUsers,
      totalVendors,
      totalCustomers,
      totalPremiumVendors,
      totalProducts,
      pendingProducts,
      totalOrders,
      pendingOrders,
      completedOrders,
    ] = await Promise.all([
      usersCol.countDocuments({}),
      usersCol.countDocuments({ role: "vendor" }),
      usersCol.countDocuments({ role: { $in: ["user", "customer"] } }),
      usersCol.countDocuments({ role: "vendor", premium: true }),
      productsCol.countDocuments({}),
      productsCol.countDocuments({ status: "pending" }),
      ordersCol.countDocuments({}),
      ordersCol.countDocuments({ status: "pending" }),
      ordersCol.countDocuments({ status: "completed" }),
    ]);

    res.json({
      totalUsers,
      totalVendors,
      totalCustomers,
      totalPremiumVendors,
      totalProducts,
      pendingProducts,
      totalOrders,
      pendingOrders,
      completedOrders,
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to load admin statistics." });
  }
});

router.get("/users", async (req, res) => {
  try {
    const { db } = await connectDB();
    const { search = "", role = "", premium = "" } = req.query;
    const query = {};

    if (search.trim()) {
      query.$or = [
        { name: { $regex: search.trim(), $options: "i" } },
        { email: { $regex: search.trim(), $options: "i" } },
      ];
    }
    if (role && role !== "all") query.role = role;
    if (premium === "true") query.premium = true;
    if (premium === "false") query.premium = { $ne: true };

    const users = await db
      .collection("user")
      .find(query, { projection: { password: 0 } })
      .sort({ createdAt: -1 })
      .toArray();

    res.json({ users });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch users." });
  }
});

router.get("/products", async (req, res) => {
  try {
    const { db } = await connectDB();
    const { status = "" } = req.query;
    const query = status && status !== "all" ? { status } : {};

    const products = await db
      .collection("products")
      .find(query)
      .sort({ createdAt: -1 })
      .toArray();

    res.json({ products });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch products." });
  }
});

router.patch("/products/:id/approval", async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!ObjectId.isValid(id) || !["approved", "rejected"].includes(status)) {
      return res
        .status(400)
        .json({ message: "Valid product ID and status ('approved'/'rejected') required." });
    }

    const { db } = await connectDB();
    const result = await db.collection("products").updateOne(
      { _id: new ObjectId(id) },
      { $set: { status, reviewedAt: new Date(), updatedAt: new Date() } }
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({ message: "Product not found." });
    }

    res.json({ message: `Product ${status} successfully.` });
  } catch (error) {
    res.status(500).json({ message: "Failed to update product approval." });
  }
});

router.get("/orders", async (req, res) => {
  try {
    const { db } = await connectDB();
    const orders = await db
      .collection("orders")
      .find({})
      .sort({ createdAt: -1 })
      .toArray();
    res.json({ orders });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch orders." });
  }
});

router.get("/payments", async (req, res) => {
  try {
    const { db } = await connectDB();
    const payments = await db
      .collection("payments")
      .find({})
      .sort({ verifiedAt: -1 })
      .toArray();
    res.json({ payments });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch payment records." });
  }
});

// New route to fix 404 on /admin/transactions
router.get("/transactions", async (req, res) => {
  try {
    const { db } = await connectDB();
    const transactions = await db
      .collection("payments")
      .find({})
      .sort({ verifiedAt: -1, createdAt: -1 })
      .toArray();
    res.json({ transactions });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch transactions." });
  }
});

export default router;