import express from "express";
import { ObjectId } from "mongodb";
import { connectDB } from "../config/db.js";
import { requireAuth, requireRole } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/", async (req, res) => {
  try {
    const { db } = await connectDB();
    const {
      search = "",
      category = "",
      minPrice = "",
      maxPrice = "",
      sort = "newest",
      page = 1,
      limit = 9,
    } = req.query;

    const query = { status: "approved" };

    if (search.trim()) {
      query.name = { $regex: search.trim(), $options: "i" };
    }

    if (category && category !== "all") {
      query.category = category;
    }

    if (minPrice !== "" || maxPrice !== "") {
      query.price = {};
      if (minPrice !== "") query.price.$gte = Number(minPrice);
      if (maxPrice !== "") query.price.$lte = Number(maxPrice);
    }

    let sortOption = { createdAt: -1 };
    if (sort === "price_asc") sortOption = { price: 1 };
    if (sort === "price_desc") sortOption = { price: -1 };

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.min(50, Math.max(1, Number(limit)));
    const skip = (pageNum - 1) * limitNum;

    const productsCol = db.collection("products");
    const [products, total] = await Promise.all([
      productsCol.find(query).sort(sortOption).skip(skip).limit(limitNum).toArray(),
      productsCol.countDocuments(query),
    ]);

    res.json({
      products,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch products." });
  }
});

router.get("/vendor/mine", requireAuth, requireRole("vendor"), async (req, res) => {
  try {
    const { db } = await connectDB();
    const products = await db
      .collection("products")
      .find({ vendorId: req.user.id })
      .sort({ createdAt: -1 })
      .toArray();
    res.json({ products });
  } catch (error) {
    res.status(500).json({ message: "Failed to load vendor products." });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid product ID." });
    }

    const { db } = await connectDB();
    const product = await db.collection("products").findOne({
      _id: new ObjectId(id),
      status: "approved",
    });

    if (!product) {
      return res.status(404).json({ message: "Product not found or not yet approved." });
    }

    res.json({ product });
  } catch (error) {
    res.status(500).json({ message: "Failed to load product details." });
  }
});

router.post("/", requireAuth, requireRole("vendor"), async (req, res) => {
  try {
    if (!req.user.premium) {
      return res.status(403).json({
        code: "PREMIUM_REQUIRED",
        message: "Premium membership is required to add products.",
      });
    }

    const { name, description, price, category, image } = req.body;
    if (!name || !description || !price || !category || !image) {
      return res.status(400).json({ message: "All product fields are required." });
    }

    const numericPrice = Number(price);
    if (isNaN(numericPrice) || numericPrice <= 0) {
      return res.status(400).json({ message: "Price must be a valid positive number." });
    }

    const { db } = await connectDB();
    const now = new Date();

    const newProduct = {
      name: name.trim(),
      description: description.trim(),
      price: numericPrice,
      category: category.trim(),
      image: image.trim(),
      vendorId: req.user.id,
      vendorInfo: {
        name: req.user.name,
        email: req.user.email,
      },
      status: "pending",
      createdAt: now,
      updatedAt: now,
    };

    const result = await db.collection("products").insertOne(newProduct);
    res.status(201).json({
      message: "Product submitted for Admin approval.",
      product: { ...newProduct, _id: result.insertedId },
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to create product." });
  }
});

router.patch("/:id", requireAuth, requireRole("vendor"), async (req, res) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid product ID." });
    }

    const { db } = await connectDB();
    const productsCol = db.collection("products");
    const existing = await productsCol.findOne({ _id: new ObjectId(id) });

    if (!existing) {
      return res.status(404).json({ message: "Product not found." });
    }

    if (existing.vendorId !== req.user.id) {
      return res.status(403).json({ message: "You can only edit your own products." });
    }

    const { name, description, price, category, image } = req.body;
    const updates = {
      updatedAt: new Date(),
      status: "pending",
    };

    if (name) updates.name = name.trim();
    if (description) updates.description = description.trim();
    if (price !== undefined && Number(price) > 0) updates.price = Number(price);
    if (category) updates.category = category.trim();
    if (image) updates.image = image.trim();

    await productsCol.updateOne({ _id: new ObjectId(id) }, { $set: updates });
    res.json({ message: "Product updated and sent for Admin re-approval." });
  } catch (error) {
    res.status(500).json({ message: "Failed to update product." });
  }
});

router.delete("/:id", requireAuth, requireRole("vendor"), async (req, res) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid product ID." });
    }

    const { db } = await connectDB();
    const productsCol = db.collection("products");
    const existing = await productsCol.findOne({ _id: new ObjectId(id) });

    if (!existing) {
      return res.status(404).json({ message: "Product not found." });
    }

    if (existing.vendorId !== req.user.id) {
      return res.status(403).json({ message: "You can only delete your own products." });
    }

    await productsCol.deleteOne({ _id: new ObjectId(id) });
    res.json({ message: "Product deleted successfully." });
  } catch (error) {
    res.status(500).json({ message: "Failed to delete product." });
  }
});

export default router;