const mongoose = require("mongoose");
const User = require("../models/user");
const Payment = require("../models/payment");
const httpError = require("../util/httpError");

const listUsers = async (req, res) => {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 25);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
        throw httpError(400, "Page must be positive and limit must be between 1 and 100.");
    }
    const filter = {};
    if (typeof req.query.q === "string" && req.query.q.trim()) {
        const escaped = req.query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        filter.$or = [
            { name: { $regex: escaped, $options: "i" } },
            { email: { $regex: escaped, $options: "i" } },
        ];
    }
    const [users, total] = await Promise.all([
        User.find(filter).select("name email role createdAt").sort({ createdAt: -1 })
            .skip((page - 1) * limit).limit(limit).lean(),
        User.countDocuments(filter),
    ]);
    return res.json({ success: true, users, page, limit, total });
};

const updateUserRole = async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.userId)) throw httpError(400, "User ID is invalid.");
    const { role } = req.body || {};
    if (!["user", "admin"].includes(role)) throw httpError(400, "Role must be user or admin.");
    const user = await User.findById(req.params.userId).select("name email role");
    if (!user) throw httpError(404, "User was not found.");
    if (user._id.toString() === req.user.id && role !== user.role) {
        throw httpError(409, "You cannot change your own administrator role.");
    }
    if (user.role === "admin" && role === "user" && await User.countDocuments({ role: "admin" }) <= 1) {
        throw httpError(409, "The last administrator cannot be demoted.");
    }
    user.role = role;
    await user.save();
    return res.json({ success: true, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
};

const listPayments = async (req, res) => {
    const payments = await Payment.find()
        .sort({ createdAt: -1 })
        .limit(500)
        .populate({
            path: "booking",
            populate: [
                { path: "user", select: "name email" },
                { path: "parkingSlot", populate: { path: "parkingLot", select: "name address" } },
            ],
        })
        .lean();
    return res.json({ success: true, payments });
};

module.exports = { listUsers, updateUserRole, listPayments };
