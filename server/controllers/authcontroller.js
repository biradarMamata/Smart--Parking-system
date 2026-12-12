const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/user");

const publicUser = (user) => ({
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    vehicles: user.vehicles || [],
    favoriteParkingLots: user.favoriteParkingLots || [],
});

const createToken = (user) => {
    if (!process.env.JWT_SECRET) {
        const error = new Error("JWT_SECRET is not configured.");
        error.statusCode = 500;
        throw error;
    }

    return jwt.sign(
        { id: user._id.toString(), role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
    );
};

const register = async (req, res) => {
    const { name, email, password } = req.body || {};
    if (!name || !email || !password) {
        return res.status(400).json({ success: false, message: "Name, email, and password are required." });
    }
    if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 80) {
        return res.status(400).json({ success: false, message: "Name must be between 2 and 80 characters." });
    }
    if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        return res.status(400).json({ success: false, message: "Enter a valid email address." });
    }
    if (typeof password !== "string" || password.length < 8) {
        return res.status(400).json({ success: false, message: "Password must be at least 8 characters." });
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (await User.exists({ email: normalizedEmail })) {
        return res.status(409).json({ success: false, message: "An account with this email already exists." });
    }

    const user = await User.create({
        name: name.trim(),
        email: normalizedEmail,
        password: await bcrypt.hash(password, 12),
    });

    return res.status(201).json({
        success: true,
        token: createToken(user),
        user: publicUser(user),
    });
};

const login = async (req, res) => {
    const { email, password } = req.body || {};
    if (typeof email !== "string" || typeof password !== "string") {
        return res.status(400).json({ success: false, message: "Email and password are required." });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user || !(await bcrypt.compare(password, user.password))) {
        return res.status(401).json({ success: false, message: "Email or password is incorrect." });
    }

    return res.json({ success: true, token: createToken(user), user: publicUser(user) });
};

const getProfile = async (req, res) => {
    const user = await User.findById(req.user.id).select("-password");
    if (!user) {
        return res.status(404).json({ success: false, message: "User account was not found." });
    }
    return res.json({ success: true, user: publicUser(user) });
};

module.exports = { register, login, getProfile };