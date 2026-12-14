import express from "express";
import multer from "multer";

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "image/webp", "image/jpg"];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only JPG, PNG, and WEBP images are allowed."));
    }
  },
});

router.post("/", upload.single("image"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "No image file provided." });
    }

    const apiKey = process.env.IMGBB_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ message: "ImgBB API key is not configured on server." });
    }

    const base64Image = req.file.buffer.toString("base64");
    const formData = new URLSearchParams();
    formData.append("image", base64Image);

    const imgbbRes = await fetch(`https://api.imgbb.com/1/upload?key=${apiKey}`, {
      method: "POST",
      body: formData,
    });

    const imgbbData = await imgbbRes.json();

    if (!imgbbRes.ok || !imgbbData.success) {
      return res.status(502).json({
        message: imgbbData?.error?.message || "Failed to upload image to ImgBB.",
      });
    }

    res.json({
      url: imgbbData.data.display_url || imgbbData.data.url,
    });
  } catch (error) {
    res.status(400).json({ message: error.message || "Image upload failed." });
  }
});

export default router;