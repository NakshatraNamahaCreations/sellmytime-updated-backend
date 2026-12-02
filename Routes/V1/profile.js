const express = require("express");
const multer = require("multer");
const { profileStorage } = require("../../utills/cloudinary");
const c = require("../../Controller/V1/Profile");

const router = express.Router();

// Photos only — version 1 has no video on profiles.
const upload = multer({
  storage: profileStorage,
  limits: { fileSize: 8 * 1024 * 1024 }, // 8 MB
  fileFilter: (_req, file, cb) => {
    if (!/^image\/(jpeg|jpg|png|webp|heic|heif)$/i.test(file.mimetype)) {
      return cb(new Error("Only JPG, PNG, WEBP or HEIC images are allowed"));
    }
    cb(null, true);
  },
});

/** Turn multer/cloudinary failures into the module's JSON error shape. */
const withUpload = (field) => (req, res, next) =>
  upload.single(field)(req, res, (err) => {
    if (!err) return next();
    const tooBig = err.code === "LIMIT_FILE_SIZE";
    return res.status(400).json({
      success: false,
      message: tooBig ? "Photo must be 8 MB or smaller" : err.message || "Upload failed",
    });
  });

router.get("/:experience", c.getMyProfile);
router.post("/:experience", c.createProfile);
router.patch("/:experience", c.updateProfile);
router.patch("/:experience/status", c.setStatus);
router.delete("/:experience", c.deleteProfile);

router.post("/:experience/photo", withUpload("photo"), c.uploadPhoto);
router.delete("/:experience/photo/:photoId", c.deletePhoto);
router.patch("/:experience/photo/:photoId/main", c.setMainPhoto);

module.exports = router;
