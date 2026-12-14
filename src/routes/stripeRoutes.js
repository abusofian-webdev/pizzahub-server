import express from "express";
import Stripe from "stripe";
import { ObjectId } from "mongodb";
import { connectDB } from "../config/db.js";
import { requireAuth, requireRole } from "../middleware/authMiddleware.js";

const router = express.Router();
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const EXPECTED_PRICE_ID = process.env.STRIPE_PRICE_ID || "price_1UmEbC2OqoijypTXMLY5eWPq";

router.post("/create-checkout-session", requireAuth, requireRole("vendor"), async (req, res) => {
  try {
    if (req.user.premium) {
      return res.status(400).json({ message: "You already have an active Premium membership." });
    }

    const clientUrl = process.env.CLIENT_URL || "http://localhost:3000";

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: req.user.email,
      client_reference_id: req.user.id,
      payment_intent_data: {
        receipt_email: req.user.email,
      },
      line_items: [
        {
          price: EXPECTED_PRICE_ID,
          quantity: 1,
        },
      ],
      metadata: {
        userId: req.user.id,
        userEmail: req.user.email,
        purpose: "vendor_lifetime_premium",
      },
      success_url: `${clientUrl}/dashboard/premium/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${clientUrl}/dashboard/premium/cancel`,
    });

    res.json({ url: session.url, sessionId: session.id });
  } catch (error) {
    console.error("Stripe Checkout Error:", error);
    res.status(500).json({ message: error.message || "Failed to create Stripe session." });
  }
});

router.post("/verify-payment", requireAuth, requireRole("vendor"), async (req, res) => {
  try {
    const { sessionId } = req.body;
    if (!sessionId || typeof sessionId !== "string") {
      return res.status(400).json({ message: "Checkout session ID is required." });
    }

    const { db } = await connectDB();
    const paymentsCol = db.collection("payments");
    const usersCol = db.collection("user");

    const existingPayment = await paymentsCol.findOne({ stripeSessionId: sessionId });
    if (existingPayment) {
      return res.json({
        verified: true,
        alreadyProcessed: true,
        message: "Premium is already active for this payment.",
      });
    }

    const session = await stripe.checkout.sessions.retrieve(sessionId, {
      expand: ["line_items"],
    });

    if (!session) {
      return res.status(404).json({ message: "Stripe Checkout Session not found." });
    }

    if (
      session.metadata?.userId !== req.user.id &&
      session.client_reference_id !== req.user.id
    ) {
      return res.status(403).json({ message: "This payment session does not belong to you." });
    }

    if (session.mode !== "payment" || session.payment_status !== "paid") {
      return res.status(400).json({
        verified: false,
        message: `Payment not completed. Current status: ${session.payment_status}`,
      });
    }

    const lineItem = session.line_items?.data?.[0];
    if (!lineItem || lineItem.price?.id !== EXPECTED_PRICE_ID || lineItem.quantity !== 1) {
      return res.status(400).json({ message: "Invalid product price or quantity in Stripe session." });
    }

    const now = new Date();
    const paymentDoc = {
      userId: req.user.id,
      userName: req.user.name,
      userEmail: req.user.email,
      stripeSessionId: session.id,
      stripePaymentIntentId: session.payment_intent || null,
      priceId: EXPECTED_PRICE_ID,
      amount: (session.amount_total || 0) / 100,
      currency: (session.currency || "usd").toUpperCase(),
      paymentStatus: session.payment_status,
      createdAt: new Date((session.created || Math.floor(Date.now() / 1000)) * 1000),
      verifiedAt: now,
    };

    await paymentsCol.updateOne(
      { stripeSessionId: session.id },
      { $setOnInsert: paymentDoc },
      { upsert: true }
    );

    const userFilter = ObjectId.isValid(req.user.id)
      ? { $or: [{ _id: new ObjectId(req.user.id) }, { id: req.user.id }] }
      : { email: req.user.email };

    await usersCol.updateOne(userFilter, {
      $set: {
        premium: true,
        premiumActivatedAt: now,
        stripeSessionId: session.id,
      },
    });

    res.json({
      verified: true,
      message: "Payment verified! Vendor Premium is now active.",
    });
  } catch (error) {
    console.error("Stripe Verify Error:", error);
    res.status(500).json({ message: error.message || "Payment verification failed." });
  }
});

router.get("/my-payments", requireAuth, requireRole("vendor"), async (req, res) => {
  try {
    const { db } = await connectDB();
    const payments = await db
      .collection("payments")
      .find({ userId: req.user.id })
      .sort({ verifiedAt: -1 })
      .toArray();
    res.json({ payments });
  } catch (error) {
    res.status(500).json({ message: "Failed to load payment history." });
  }
});

export default router;