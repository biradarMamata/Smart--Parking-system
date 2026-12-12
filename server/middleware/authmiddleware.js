const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../models/user");

const protect = async (req, res, next) => {
    const authorization = req.headers.authorization;
    if (!authorization || !authorization.startsWith("Bearer ")) {
        return res.status(401).json({ success: false, message: "Authentication is required." });
    }
    if (!process.env.JWT_SECRET) {
        return res.status(500).json({ success: false, message: "JWT_SECRET is not configured." });
    }

    let payload;
    try {
        payload = jwt.verify(authorization.slice(7), process.env.JWT_SECRET);
    } catch (error) {
        return res.status(401).json({ success: false, message: "Your session is invalid or has expired." });
    }

    if (!payload || !mongoose.isValidObjectId(payload.id)) {
        return res.status(401).json({ success: false, message: "Your session is invalid or has expired." });
    }

    const user = await User.findById(payload.id).select("_id role");
    if (!user) {
        return res.status(401).json({ success: false, message: "Your account is no longer available." });
    }
    req.user = { id: user._id.toString(), role: user.role };
    return next();
};

const adminOnly = (req, res, next) => {
    if (req.user?.role !== "admin") {
        return res.status(403).json({ success: false, message: "Administrator access is required." });
    }
    return next();
};

module.exports = { protect, adminOnly };