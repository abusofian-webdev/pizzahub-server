import express from "express";
import { ObjectId } from "mongodb";
import { connectDB } from "../config/db.js";
import { requireAuth, requireRole } from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/", requireAuth, async (req, res) => {
  try {
    const { productId, quantity } = req.body;
    const qty = Number(quantity);

    if (!productId || !ObjectId.isValid(productId) || isNaN(qty) || qty < 1 || qty > 50) {
      return res.status(400).json({ message: "Valid product ID and quantity (1-50) are required." });
    }

    const { db } = await connectDB();
    const product = await db.collection("products").findOne({
      _id: new ObjectId(productId),
      status: "approved",
    });

    if (!product) {
      return res.status(404).json({ message: "Product not found or unavailable for ordering." });
    }

    const totalAmount = Number((product.price * qty).toFixed(2));
    const orderDoc = {
      customerId: req.user.id,
      customerInfo: {
        name: req.user.name,
        email: req.user.email,
      },
      productId: product._id.toString(),
      vendorId: product.vendorId,
      vendorInfo: product.vendorInfo,
      productName: product.name,
      productImage: product.image,
      unitPrice: product.price,
      quantity: qty,
      totalAmount,
      status: "pending",
      paymentNote: "Cash on Delivery / Demo Order",
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const result = await db.collection("orders").insertOne(orderDoc);
    res.status(201).json({
      message: "Order placed successfully!",
      order: { ...orderDoc, _id: result.insertedId },
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to place order." });
  }
});

router.get("/my-orders", requireAuth, async (req, res) => {
  try {
    const { db } = await connectDB();
    const orders = await db
      .collection("orders")
      .find({ customerId: req.user.id })
      .sort({ createdAt: -1 })
      .toArray();
    res.json({ orders });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch your orders." });
  }
});

router.patch("/:id/cancel", requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid order ID." });
    }

    const { db } = await connectDB();
    const ordersCol = db.collection("orders");
    const order = await ordersCol.findOne({ _id: new ObjectId(id) });

    if (!order) return res.status(404).json({ message: "Order not found." });
    if (order.customerId !== req.user.id) {
      return res.status(403).json({ message: "Unauthorized to cancel this order." });
    }
    if (order.status !== "pending") {
      return res.status(400).json({ message: `Cannot cancel order in '${order.status}' status.` });
    }

    await ordersCol.updateOne(
      { _id: new ObjectId(id) },
      { $set: { status: "cancelled", updatedAt: new Date() } }
    );
    res.json({ message: "Order cancelled successfully." });
  } catch (error) {
    res.status(500).json({ message: "Failed to cancel order." });
  }
});

router.get("/vendor/incoming", requireAuth, requireRole("vendor"), async (req, res) => {
  try {
    const { db } = await connectDB();
    const orders = await db
      .collection("orders")
      .find({ vendorId: req.user.id })
      .sort({ createdAt: -1 })
      .toArray();
    res.json({ orders });
  } catch (error) {
    res.status(500).json({ message: "Failed to load incoming orders." });
  }
});

router.patch("/:id/status", requireAuth, requireRole("vendor"), async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const allowedTransitions = {
      pending: ["accepted", "cancelled"],
      accepted: ["completed", "cancelled"],
    };

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid order ID." });
    }

    const { db } = await connectDB();
    const ordersCol = db.collection("orders");
    const order = await ordersCol.findOne({ _id: new ObjectId(id) });

    if (!order) return res.status(404).json({ message: "Order not found." });
    if (order.vendorId !== req.user.id) {
      return res.status(403).json({ message: "You can only manage orders for your own products." });
    }

    const validNext = allowedTransitions[order.status] || [];
    if (!validNext.includes(status)) {
      return res.status(400).json({
        message: `Invalid transition from '${order.status}' to '${status}'.`,
      });
    }

    await ordersCol.updateOne(
      { _id: new ObjectId(id) },
      { $set: { status, updatedAt: new Date() } }
    );

    res.json({ message: `Order marked as ${status}.` });
  } catch (error) {
    res.status(500).json({ message: "Failed to update order status." });
  }
});

export default router;