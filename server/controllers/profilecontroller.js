const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const User = require("../models/user");
const ParkingLot = require("../models/parkinglot");
const httpError = require("../util/httpError");
const { buildAvailability } = require("./parkingcontroller");

const validVehicleTypes = ["car", "bike", "ev"];
const profileProjection = "name email role vehicles favoriteParkingLots";

const getProfile = async (req, res) => {
    const user = await User.findById(req.user.id).select(profileProjection);
    if (!user) throw httpError(404, "User account was not found.");
    return res.json({ success: true, user });
};

const updateProfile = async (req, res) => {
    const user = await User.findById(req.user.id);
    if (!user) throw httpError(404, "User account was not found.");

    const { name, currentPassword, newPassword } = req.body || {};
    if (name !== undefined) {
        if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 80) {
            throw httpError(400, "Name must be between 2 and 80 characters.");
        }
        user.name = name.trim();
    }

    if (currentPassword !== undefined || newPassword !== undefined) {
        if (typeof currentPassword !== "string" || typeof newPassword !== "string" || newPassword.length < 8) {
            throw httpError(400, "Enter your current password and a new password of at least 8 characters.");
        }
        if (!(await bcrypt.compare(currentPassword, user.password))) {
            throw httpError(403, "Current password is incorrect.");
        }
        user.password = await bcrypt.hash(newPassword, 12);
    }

    await user.save();
    const safeUser = await User.findById(user._id).select(profileProjection);
    return res.json({
        success: true,
        user: {
            id: safeUser._id,
            name: safeUser.name,
            email: safeUser.email,
            role: safeUser.role,
            vehicles: safeUser.vehicles,
            favoriteParkingLots: safeUser.favoriteParkingLots,
        },
    });
};

const createVehicle = async (req, res) => {
    const { label, registrationNumber, vehicleType } = req.body || {};
    if (typeof label !== "string" || !label.trim() || label.trim().length > 40
        || typeof registrationNumber !== "string" || !registrationNumber.trim()
        || registrationNumber.trim().length > 20 || !validVehicleTypes.includes(vehicleType)) {
        throw httpError(400, "Provide a vehicle name, registration number, and valid vehicle type.");
    }

    const user = await User.findById(req.user.id);
    if (!user) throw httpError(404, "User account was not found.");
    const normalizedRegistration = registrationNumber.trim().toUpperCase();
    if (user.vehicles.some((vehicle) => vehicle.registrationNumber === normalizedRegistration)) {
        throw httpError(409, "That registration number is already on your account.");
    }
    user.vehicles.push({ label: label.trim(), registrationNumber: normalizedRegistration, vehicleType });
    await user.save();
    return res.status(201).json({ success: true, vehicles: user.vehicles });
};

const updateVehicle = async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.vehicleId)) throw httpError(400, "Vehicle ID is invalid.");
    const { label, registrationNumber, vehicleType } = req.body || {};
    if (label !== undefined && (typeof label !== "string" || !label.trim() || label.trim().length > 40)) {
        throw httpError(400, "Vehicle name must be between 1 and 40 characters.");
    }
    if (registrationNumber !== undefined
        && (typeof registrationNumber !== "string" || !registrationNumber.trim() || registrationNumber.trim().length > 20)) {
        throw httpError(400, "Registration number must be between 1 and 20 characters.");
    }
    if (vehicleType !== undefined && !validVehicleTypes.includes(vehicleType)) {
        throw httpError(400, "Vehicle type must be car, bike, or ev.");
    }

    const user = await User.findById(req.user.id);
    if (!user) throw httpError(404, "User account was not found.");
    const vehicle = user.vehicles.id(req.params.vehicleId);
    if (!vehicle) throw httpError(404, "Vehicle was not found.");
    if (registrationNumber !== undefined) {
        const normalized = registrationNumber.trim().toUpperCase();
        if (user.vehicles.some((item) => item.id !== vehicle.id && item.registrationNumber === normalized)) {
            throw httpError(409, "That registration number is already on your account.");
        }
        vehicle.registrationNumber = normalized;
    }
    if (label !== undefined) vehicle.label = label.trim();
    if (vehicleType !== undefined) vehicle.vehicleType = vehicleType;
    await user.save();
    return res.json({ success: true, vehicles: user.vehicles });
};

const deleteVehicle = async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.vehicleId)) throw httpError(400, "Vehicle ID is invalid.");
    const user = await User.findById(req.user.id);
    if (!user) throw httpError(404, "User account was not found.");
    if (!user.vehicles.id(req.params.vehicleId)) throw httpError(404, "Vehicle was not found.");
    user.vehicles.pull(req.params.vehicleId);
    await user.save();
    return res.json({ success: true, vehicles: user.vehicles });
};

const listFavorites = async (req, res) => {
    const user = await User.findById(req.user.id)
        .select("favoriteParkingLots")
        .populate({ path: "favoriteParkingLots", match: { isActive: true }, select: "+demoData" });
    if (!user) throw httpError(404, "User account was not found.");
    const favorites = await Promise.all(user.favoriteParkingLots.filter(Boolean).map(async (lot) => {
        const result = await buildAvailability(lot, {});
        const { demoData, ...lotData } = result.lot;
        return { ...lotData, isSampleData: demoData === true };
    }));
    return res.json({ success: true, favorites });
};

const addFavorite = async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.lotId)) throw httpError(400, "Parking facility ID is invalid.");
    const lot = await ParkingLot.findOne({ _id: req.params.lotId, isActive: true });
    if (!lot) throw httpError(404, "Active parking facility was not found.");
    await User.updateOne({ _id: req.user.id }, { $addToSet: { favoriteParkingLots: lot._id } });
    return res.status(201).json({ success: true, lotId: lot._id });
};

const removeFavorite = async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.lotId)) throw httpError(400, "Parking facility ID is invalid.");
    await User.updateOne({ _id: req.user.id }, { $pull: { favoriteParkingLots: req.params.lotId } });
    return res.json({ success: true });
};

const listNotifications = async (req, res) => {
    const user = await User.findById(req.user.id).select("+notifications");
    if (!user) throw httpError(404, "User account was not found.");
    const notifications = [...user.notifications].sort((a, b) => b.createdAt - a.createdAt);
    return res.json({ success: true, notifications });
};

const markNotificationRead = async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.notificationId)) throw httpError(400, "Notification ID is invalid.");
    const user = await User.findById(req.user.id).select("+notifications");
    if (!user) throw httpError(404, "User account was not found.");
    const notification = user.notifications.id(req.params.notificationId);
    if (!notification) throw httpError(404, "Notification was not found.");
    notification.readAt = notification.readAt || new Date();
    await user.save();
    return res.json({ success: true, notification });
};

module.exports = {
    getProfile,
    updateProfile,
    createVehicle,
    updateVehicle,
    deleteVehicle,
    listFavorites,
    addFavorite,
    removeFavorite,
    listNotifications,
    markNotificationRead,
};
