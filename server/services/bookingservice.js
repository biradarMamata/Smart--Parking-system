const { randomUUID } = require("crypto");
const Booking = require("../models/booking");
const ParkingSlot = require("../models/parkingslot");
const ParkingLot = require("../models/parkinglot");
const Payment = require("../models/payment");
const httpError = require("../util/httpError");

const calculateAmount = (lot, slot, startTime, endTime) => {
    const milliseconds = endTime.getTime() - startTime.getTime();
    const hours = Math.max(1, Math.ceil(milliseconds / 3_600_000));
    const rate = lot.hourlyRates?.get
        ? lot.hourlyRates.get(slot.vehicleType)
        : lot.hourlyRates?.[slot.vehicleType];
    return { hours, amount: Math.round((Number(rate || 0) * hours) * 100) / 100 };
};

const createBooking = async ({ userId, lotId, slotId, vehicleType, startTime, endTime }) => {
    const lockOwner = randomUUID();
    const lockExpiresAt = new Date(Date.now() + 30_000);
    let createdBooking;
    const slot = await ParkingSlot.findOneAndUpdate(
        {
            _id: slotId,
            isActive: true,
            $or: [
                { reservationLockOwner: null },
                { reservationLockOwner: { $exists: false } },
                { reservationLockExpiresAt: { $lte: new Date() } },
                { reservationLockExpiresAt: null },
            ],
        },
        {
            $set: {
                reservationLockOwner: lockOwner,
                reservationLockExpiresAt: lockExpiresAt,
            },
            $inc: { reservationVersion: 1 },
        },
        { returnDocument: "after" }
    );

    if (!slot) {
        throw httpError(409, "This slot is temporarily being reserved by another request.");
    }

    try {
        const lot = await ParkingLot.findOne({ _id: slot.parkingLot, isActive: true });
        if (!lot) {
            throw httpError(409, "This parking facility is no longer active.");
        }
        if (lotId && slot.parkingLot.toString() !== lotId) {
            throw httpError(409, "This slot does not belong to the selected parking facility.");
        }
        if (vehicleType && slot.vehicleType !== vehicleType) {
            throw httpError(409, "This slot does not support the requested vehicle type.");
        }

        const conflict = await Booking.exists({
            parkingSlot: slot._id,
            status: { $in: ["pending_payment", "confirmed", "checked_in"] },
            startTime: { $lt: endTime },
            endTime: { $gt: startTime },
            $or: [
                { status: { $ne: "pending_payment" } },
                { holdExpiresAt: { $gt: new Date() } },
            ],
        });
        if (conflict) {
            throw httpError(409, "This slot is already reserved for part of that time.");
        }

        const [booking] = await Booking.create([{
            user: userId,
            parkingSlot: slot._id,
            startTime,
            endTime,
            status: "pending_payment",
            vehicleType: slot.vehicleType,
            vehicleRegistration: vehicleType ? "" : "",
            holdExpiresAt: new Date(Date.now() + 10 * 60_000),
            amount: calculateAmount(lot, slot, startTime, endTime).amount,
            bookingReference: `SP-${randomUUID().replace(/-/g, "").slice(0, 10).toUpperCase()}`,
        }]);
        createdBooking = booking;
    } finally {
        await ParkingSlot.updateOne(
            { _id: slotId, reservationLockOwner: lockOwner },
            { $set: { reservationLockOwner: null, reservationLockExpiresAt: null } }
        );
    }

    return Booking.findById(createdBooking._id)
        .populate({ path: "parkingSlot", populate: { path: "parkingLot" } })
        .populate("user", "name email");
};

module.exports = { createBooking, calculateAmount };
