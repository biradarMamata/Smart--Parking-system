const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { register, login, getProfile } = require("../controllers/authcontroller");
const profile = require("../controllers/profilecontroller");
const { protect } = require("../middleware/authmiddleware");

const router = express.Router();

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { success: false, message: "Too many authentication attempts. Try again later." },
});

router.post("/register", authLimiter, register);
router.post("/login", authLimiter, login);
router.get("/me", protect, getProfile);
router.patch("/me", protect, profile.updateProfile);
router.post("/me/vehicles", protect, profile.createVehicle);
router.patch("/me/vehicles/:vehicleId", protect, profile.updateVehicle);
router.delete("/me/vehicles/:vehicleId", protect, profile.deleteVehicle);
router.get("/me/favorites", protect, profile.listFavorites);
router.post("/me/favorites/:lotId", protect, profile.addFavorite);
router.delete("/me/favorites/:lotId", protect, profile.removeFavorite);
router.get("/me/notifications", protect, profile.listNotifications);
router.patch("/me/notifications/:notificationId/read", protect, profile.markNotificationRead);

module.exports = router;