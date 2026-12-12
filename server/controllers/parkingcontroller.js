const mongoose = require("mongoose");
const ParkingLot = require("../models/parkinglot");
const ParkingSlot = require("../models/parkingslot");
const Booking = require("../models/booking");
const httpError = require("../util/httpError");

const validVehicleTypes = ["car", "bike", "ev"];

const normalizeAmenities = (amenities) => {
    if (amenities === undefined) return [];
    if (!Array.isArray(amenities) || amenities.length > 20
        || amenities.some((amenity) => typeof amenity !== "string" || amenity.trim().length > 40)) {
        throw httpError(400, "Amenities must be a list of up to 20 labels, each 40 characters or fewer.");
    }
    return [...new Set(amenities.map((amenity) => amenity.trim()).filter(Boolean))];
};

const availabilityWindow = (query) => {
    if (!query.from && !query.to) {
        const from = new Date();
        return { from, to: new Date(from.getTime() + 60_000) };
    }
    const from = new Date(query.from);
    const to = new Date(query.to);
    if (!query.from || !query.to || Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to <= from) {
        throw httpError(400, "Provide a valid availability window using both from and to.");
    }
    return { from, to };
};

const buildAvailability = async (lot, query) => {
    const { from, to } = availabilityWindow(query);
    const slotFilter = { parkingLot: lot._id, isActive: true };
    if (query.vehicleType) {
        if (!validVehicleTypes.includes(query.vehicleType)) {
            throw httpError(400, "vehicleType must be car, bike, or ev.");
        }
        slotFilter.vehicleType = query.vehicleType;
    }

    const slots = await ParkingSlot.find({ ...slotFilter, maintenanceMode: { $ne: true } }).sort({ slotNumber: 1 }).lean();
    const busy = await Booking.find({
        parkingSlot: { $in: slots.map((slot) => slot._id) },
        startTime: { $lt: to },
        endTime: { $gt: from },
        $or: [
            { status: { $in: ["confirmed", "checked_in"] } },
            { status: "pending_payment", holdExpiresAt: { $gt: new Date() } },
        ],
    }).select("parkingSlot").lean();
    const busyIds = new Set(busy.map((booking) => booking.parkingSlot.toString()));
    const slotResults = slots.map((slot) => ({
        ...slot,
        available: !busyIds.has(slot._id.toString()),
    }));

    return {
        lot: {
            ...(({ demoData, demoKey, ...publicLot }) => ({
                ...publicLot,
                isSampleData: demoData === true,
            }))(lot.toObject()),
            totalSlots: slots.length,
            availableSlots: slotResults.filter((slot) => slot.available).length,
        },
        slots: slotResults,
        window: { from, to },
    };
};

const listLots = async (req, res) => {
    const filters = { isActive: true };
    if (req.query.q) {
        const escaped = req.query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        filters.$or = [
            { name: { $regex: escaped, $options: "i" } },
            { address: { $regex: escaped, $options: "i" } },
        ];
    }
    const lots = await ParkingLot.find(filters).select("+demoData").sort({ name: 1 });
    const results = await Promise.all(lots.map((lot) => buildAvailability(lot, req.query)));
    return res.json({ success: true, lots: results.map((item) => item.lot) });
};

const listAdminInventory = async (req, res) => {
    const lots = await ParkingLot.find().select("+demoData").sort({ name: 1 });
    const slots = await ParkingSlot.find({ parkingLot: { $in: lots.map((lot) => lot._id) } })
        .sort({ slotNumber: 1 })
        .lean();
    const { from, to } = availabilityWindow({});
    const activeSlotIds = slots.filter((slot) => slot.isActive).map((slot) => slot._id);
    const busy = await Booking.find({
        parkingSlot: { $in: activeSlotIds },
        startTime: { $lt: to },
        endTime: { $gt: from },
        $or: [
            { status: { $in: ["confirmed", "checked_in"] } },
            { status: "pending_payment", holdExpiresAt: { $gt: new Date() } },
        ],
    }).select("parkingSlot").lean();
    const busyIds = new Set(busy.map((booking) => booking.parkingSlot.toString()));
    const slotsByLot = new Map();
    for (const slot of slots) {
        const key = slot.parkingLot.toString();
        const grouped = slotsByLot.get(key) || [];
        grouped.push({
            ...slot,
            available: slot.isActive && busyIds.has(slot._id.toString()) === false,
        });
        slotsByLot.set(key, grouped);
    }

    return res.json({
        success: true,
        lots: lots.map((lot) => {
            const lotSlots = slotsByLot.get(lot._id.toString()) || [];
            const { demoData, demoKey, ...lotData } = lot.toObject();
            return {
                ...lotData,
                isSampleData: demoData === true,
                totalSlots: lotSlots.filter((slot) => slot.isActive).length,
                slots: lotSlots.map((slot) => ({
                    ...slot,
                    available: lot.isActive && slot.isActive && slot.available,
                })),
            };
        }),
    });
};

const getLot = async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
        throw httpError(400, "Parking facility ID is invalid.");
    }
    const lot = await ParkingLot.findOne({ _id: req.params.id, isActive: true }).select("+demoData");
    if (!lot) throw httpError(404, "Parking facility was not found.");
    return res.json({ success: true, ...(await buildAvailability(lot, req.query)) });
};

const listLotSlots = async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.lotId)) throw httpError(400, "Parking facility ID is invalid.");
    const lot = await ParkingLot.findOne({ _id: req.params.lotId, isActive: true });
    if (!lot) throw httpError(404, "Parking facility was not found.");
    const result = await buildAvailability(lot, req.query);
    return res.json({ success: true, slots: result.slots, window: result.window });
};

const createLot = async (req, res) => {
    const {
        name, address, totalSlots, description, vehicleType = "car",
        amenities = [], accessibleParking = false, operatingHours = "24 hours",
        vehicleTypes, hourlyRates,
    } = req.body || {};
    const slotCount = Number(totalSlots);
    if (typeof name !== "string" || !name.trim() || typeof address !== "string" || !address.trim()
        || !Number.isInteger(slotCount) || slotCount < 1 || slotCount > 250) {
        throw httpError(400, "Name, address, and totalSlots (an integer from 1 to 250) are required.");
    }
    if (!validVehicleTypes.includes(vehicleType)) {
        throw httpError(400, "vehicleType must be car, bike, or ev.");
    }
    if (typeof accessibleParking !== "boolean") {
        throw httpError(400, "accessibleParking must be a boolean.");
    }
    const normalizedVehicleTypes = Array.isArray(vehicleTypes)
        ? [...new Set(vehicleTypes.filter((type) => validVehicleTypes.includes(type)))]
        : [vehicleType];
    if (!normalizedVehicleTypes.length) throw httpError(400, "At least one valid vehicle type is required.");
    const normalizedRates = {};
    for (const type of normalizedVehicleTypes) {
        const value = hourlyRates?.[type];
        normalizedRates[type] = value === undefined ? ({ car: 40, bike: 20, ev: 50 })[type] : Number(value);
        if (!Number.isFinite(normalizedRates[type]) || normalizedRates[type] < 0) {
            throw httpError(400, "Hourly rates must be non-negative numbers.");
        }
    }
    const lot = await ParkingLot.create({
        name: name.trim(),
        address: address.trim(),
        totalSlots: slotCount,
        description: typeof description === "string" ? description.trim() : "",
        amenities: normalizeAmenities(amenities),
        accessibleParking,
        operatingHours: typeof operatingHours === "string" ? operatingHours.trim() : "24 hours",
        vehicleTypes: normalizedVehicleTypes,
        hourlyRates: normalizedRates,
    });
    try {
        const slots = Array.from({ length: slotCount }, (_, index) => ({
            parkingLot: lot._id,
            slotNumber: `P-${String(index + 1).padStart(3, "0")}`,
            vehicleType,
        }));
        await ParkingSlot.insertMany(slots);
    } catch (error) {
        await ParkingSlot.deleteMany({ parkingLot: lot._id });
        await ParkingLot.deleteOne({ _id: lot._id });
        throw error;
    }
    return res.status(201).json({ success: true, lot });
};

const updateLot = async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw httpError(400, "Parking facility ID is invalid.");
    const updates = {};
    if (req.body?.totalSlots !== undefined) {
        throw httpError(400, "totalSlots is managed by the parking slot inventory.");
    }
    for (const key of ["name", "address", "description", "isActive", "accessibleParking", "operatingHours"]) {
        if (req.body?.[key] !== undefined) updates[key] = req.body[key];
    }
    if (updates.accessibleParking !== undefined && typeof updates.accessibleParking !== "boolean") {
        throw httpError(400, "accessibleParking must be a boolean.");
    }
    if (req.body?.amenities !== undefined) updates.amenities = normalizeAmenities(req.body.amenities);
    if (req.body?.hourlyRates !== undefined) {
        const rates = {};
        for (const [type, value] of Object.entries(req.body.hourlyRates)) {
            if (!validVehicleTypes.includes(type) || !Number.isFinite(Number(value)) || Number(value) < 0) {
                throw httpError(400, "Hourly rates must use valid vehicle types and non-negative numbers.");
            }
            rates[type] = Number(value);
        }
        updates.hourlyRates = rates;
    }
    const lot = await ParkingLot.findByIdAndUpdate(req.params.id, updates, { returnDocument: "after", runValidators: true });
    if (!lot) throw httpError(404, "Parking facility was not found.");
    return res.json({ success: true, lot });
};

const deactivateLot = async (req, res) => updateLot({ ...req, body: { isActive: false } }, res);

const createSlot = async (req, res) => {
    const { slotNumber, vehicleType, floor = "Ground", section = "", maintenanceMode = false } = req.body || {};
    if (typeof slotNumber !== "string" || !slotNumber.trim() || !validVehicleTypes.includes(vehicleType)) {
        throw httpError(400, "slotNumber and a valid vehicleType (car, bike, ev) are required.");
    }
    if (!mongoose.isValidObjectId(req.params.lotId)) throw httpError(400, "Parking facility ID is invalid.");
    const lot = await ParkingLot.findOne({ _id: req.params.lotId, isActive: true });
    if (!lot) throw httpError(404, "Active parking facility was not found.");
    const slot = await ParkingSlot.create({
        parkingLot: lot._id,
        slotNumber: slotNumber.trim(),
        vehicleType,
        floor: typeof floor === "string" ? floor.trim() : "Ground",
        section: typeof section === "string" ? section.trim() : "",
        maintenanceMode: maintenanceMode === true,
    });
    await ParkingLot.updateOne({ _id: lot._id }, { $inc: { totalSlots: 1 } });
    return res.status(201).json({ success: true, slot });
};

const updateSlot = async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.slotId)) throw httpError(400, "Parking slot ID is invalid.");
    const updates = {};
    for (const key of ["slotNumber", "vehicleType", "isActive", "floor", "section", "maintenanceMode"]) {
        if (req.body?.[key] !== undefined) updates[key] = req.body[key];
    }
    if (updates.vehicleType && !validVehicleTypes.includes(updates.vehicleType)) {
        throw httpError(400, "vehicleType must be car, bike, or ev.");
    }
    const current = await ParkingSlot.findById(req.params.slotId);
    if (!current) throw httpError(404, "Parking slot was not found.");
    const slot = await ParkingSlot.findByIdAndUpdate(req.params.slotId, updates, { returnDocument: "after", runValidators: true });
    if (updates.isActive === false && current.isActive === true) {
        await ParkingLot.updateOne({ _id: current.parkingLot }, { $inc: { totalSlots: -1 } });
    } else if (updates.isActive === true && current.isActive === false) {
        await ParkingLot.updateOne({ _id: current.parkingLot }, { $inc: { totalSlots: 1 } });
    }
    return res.json({ success: true, slot });
};

const deactivateSlot = async (req, res) => updateSlot({ ...req, body: { isActive: false } }, res);

module.exports = {
    availabilityWindow,
    buildAvailability,
    normalizeAmenities,
    listLots,
    listAdminInventory,
    getLot,
    listLotSlots,
    createLot,
    updateLot,
    deactivateLot,
    createSlot,
    updateSlot,
    deactivateSlot,
};