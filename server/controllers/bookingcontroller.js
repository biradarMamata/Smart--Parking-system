const mongoose = require("mongoose");
const Booking = require("../models/booking");
const httpError = require("../util/httpError");
const { parseBookingInterval } = require("../util/bookingTime");
const { createBooking } = require("../services/bookingservice");
const { addNotification } = require("../services/notificationservice");
const Payment = require("../models/payment");

const recordNotification = async (data) => {
    try {
        const result = await addNotification(data);
        if (result.matchedCount !== 1) throw new Error("Notification recipient was not found.");
    } catch (error) {
        console.error("Could not persist a booking notification:", error.message);
    }
};

const bookingFields = () => ({
    path: "parkingSlot",
    populate: { path: "parkingLot", select: "name address isActive" },
});

const expireHolds = async () => {
    const expired = await Booking.find({
        status: "pending_payment",
        holdExpiresAt: { $lte: new Date() },
    });
    for (const booking of expired) {
        booking.status = "expired";
        booking.holdExpiresAt = null;
        await booking.save();
    }
};

const attachPayments = async (bookings) => {
    if (!Array.isArray(bookings) || !bookings.length) return bookings;
    const payments = await Payment.find({
        booking: { $in: bookings.map((booking) => booking._id) },
    }).lean();
    const byBooking = new Map(payments.map((payment) => [payment.booking.toString(), payment]));
    return bookings.map((booking) => ({
        ...booking.toObject ? booking.toObject() : booking,
        payment: byBooking.get(booking._id.toString()) || null,
    }));
};

const simulatePayment = async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw httpError(400, "Booking ID is invalid.");
    await expireHolds();
    const { method, outcome = "success" } = req.body || {};
    if (!["upi", "card", "wallet"].includes(method)) throw httpError(400, "A valid simulated payment method is required.");
    if (!["success", "failed", "cancelled"].includes(outcome)) throw httpError(400, "Payment outcome must be success, failed, or cancelled.");

    const booking = await Booking.findOne({ _id: req.params.id, user: req.user.id })
        .populate(bookingFields());
    if (!booking) throw httpError(404, "Booking was not found.");
    if (booking.status === "confirmed") {
        const existing = await Payment.findOne({ booking: booking._id });
        return res.json({ success: true, booking, payment: existing });
    }
    if (booking.status !== "pending_payment") throw httpError(409, "This booking is no longer available for payment.");
    if (booking.holdExpiresAt && booking.holdExpiresAt <= new Date()) throw httpError(409, "The reservation hold has expired.");

    let payment = await Payment.findOne({ booking: booking._id });
    if (!payment) {
        const reference = `TX-${require("crypto").randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()}`;
        payment = await Payment.create({
            booking: booking._id,
            transactionReference: reference,
            amount: booking.amount,
            currency: booking.currency,
            method,
        });
    }

    if (outcome === "success") {
        payment.status = "successful";
        payment.completedAt = new Date();
        booking.status = "confirmed";
        booking.holdExpiresAt = null;
        await Promise.all([payment.save(), booking.save()]);
        await recordNotification({
            userId: req.user.id,
            type: "booking_confirmed",
            title: "Reservation confirmed",
            message: `${booking.parkingSlot?.parkingLot?.name || "Your parking facility"} · ${booking.bookingReference}`,
            bookingId: booking._id,
        });
        return res.json({ success: true, booking, payment });
    }

    payment.status = outcome === "cancelled" ? "cancelled" : "failed";
    payment.completedAt = new Date();
    booking.status = outcome === "cancelled" ? "cancelled" : "expired";
    booking.holdExpiresAt = null;
    await Promise.all([payment.save(), booking.save()]);
    return res.json({ success: false, booking, payment, message: outcome === "cancelled" ? "Payment cancelled." : "Test payment failed." });
};

const create = async (req, res) => {
    const { lotId, slotId, startTime, endTime, vehicleType } = req.body || {};
    if (!mongoose.isValidObjectId(slotId)) throw httpError(400, "A valid slotId is required.");
    if (lotId !== undefined && !mongoose.isValidObjectId(lotId)) throw httpError(400, "A valid lotId is required.");
    const interval = parseBookingInterval(startTime, endTime);
    const booking = await createBooking({ userId: req.user.id, lotId, slotId, vehicleType, ...interval });
    await recordNotification({
        userId: req.user.id,
        type: "booking_confirmed",
        title: "Reservation hold created",
        message: `${booking.parkingSlot?.parkingLot?.name || "Your parking facility"} · ${booking.bookingReference}`,
        bookingId: booking._id,
    });
    return res.status(201).json({ success: true, booking });
};

const listMine = async (req, res) => {
    await expireHolds();
    const bookings = await Booking.find({ user: req.user.id })
        .sort({ startTime: -1 })
        .populate(bookingFields());
    return res.json({ success: true, bookings: await attachPayments(bookings) });
};

const getOne = async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw httpError(400, "Booking ID is invalid.");
    const filter = { _id: req.params.id };
    if (req.user.role !== "admin") filter.user = req.user.id;
    const booking = await Booking.findOne(filter).populate(bookingFields()).populate("user", "name email");
    if (!booking) throw httpError(404, "Booking was not found.");
    const [enriched] = await attachPayments([booking]);
    return res.json({ success: true, booking: enriched });
};

const cancel = async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw httpError(400, "Booking ID is invalid.");
    const filter = { _id: req.params.id, status: { $in: ["pending_payment", "confirmed", "checked_in"] } };
    if (req.user.role !== "admin") {
        filter.user = req.user.id;
        filter.startTime = { $gt: new Date() };
    }
    const booking = await Booking.findOneAndUpdate(
        filter,
        { $set: { status: "cancelled" } },
        { returnDocument: "after", runValidators: true }
    ).populate(bookingFields()).populate("user", "_id");
    if (!booking) {
        throw httpError(409, "Booking was not found, is already inactive, or has already started.");
    }
    await recordNotification({
        userId: booking.user?._id || req.user.id,
        type: "booking_cancelled",
        title: "Reservation cancelled",
        message: `${booking.parkingSlot?.parkingLot?.name || "Your parking facility"} · ${booking.bookingReference}`,
        bookingId: booking._id,
    });
    const payment = await Payment.findOne({ booking: booking._id });
    if (payment?.status === "successful") {
        payment.status = "refunded";
        payment.completedAt = new Date();
        await payment.save();
    }
    return res.json({ success: true, booking });
};

const listAll = async (req, res) => {
    await expireHolds();
    const filter = {};
    if (req.query.status) {
        if (!["pending_payment", "confirmed", "checked_in", "checked_out", "cancelled", "expired", "completed"].includes(req.query.status)) {
            throw httpError(400, "A valid booking status is required.");
        }
        filter.status = req.query.status;
    }
    const bookings = await Booking.find(filter)
        .sort({ startTime: -1 })
        .populate(bookingFields())
        .populate("user", "name email");
    return res.json({ success: true, bookings: await attachPayments(bookings) });
};

const updateStatus = async (req, res) => {
    const { status } = req.body || {};
    if (!mongoose.isValidObjectId(req.params.id)) throw httpError(400, "Booking ID is invalid.");
    if (!["confirmed", "checked_in", "checked_out", "cancelled", "completed"].includes(status)) {
        throw httpError(400, "A valid booking status is required.");
    }
    const current = await Booking.findById(req.params.id);
    if (!current) throw httpError(404, "Booking was not found.");
    const allowedTransitions = {
        confirmed: ["checked_in", "cancelled", "completed"],
        checked_in: ["checked_out", "cancelled"],
        checked_out: ["completed"],
        pending_payment: ["cancelled"],
    };
    if (!allowedTransitions[current.status]?.includes(status)) {
        throw httpError(409, `A booking cannot transition from ${current.status} to ${status}.`);
    }
    if (status === "completed" && current.endTime > new Date()) {
        throw httpError(409, "A booking can only be marked completed after its end time.");
    }
    const previousStatus = current.status;
    current.status = status;
    if (status === "checked_in") current.checkedInAt = new Date();
    if (status === "checked_out") current.checkedOutAt = new Date();
    await current.save();
    await current.populate(bookingFields());
    await current.populate("user", "name email");
    if (previousStatus !== status) {
        const notificationType = status === "cancelled" ? "booking_cancelled" : "booking_completed";
        await recordNotification({
            userId: current.user._id,
            type: notificationType,
            title: status === "cancelled" ? "Reservation cancelled" : "Reservation completed",
            message: `${current.parkingSlot?.parkingLot?.name || "Your parking facility"} · ${current.bookingReference}`,
            bookingId: current._id,
        });
        if (status === "cancelled") {
            const payment = await Payment.findOne({ booking: current._id, status: "successful" });
            if (payment) {
                payment.status = "refunded";
                payment.completedAt = new Date();
                await payment.save();
            }
        }
    }
    return res.json({ success: true, booking: current });
};

module.exports = { create, listMine, getOne, cancel, listAll, updateStatus, simulatePayment };