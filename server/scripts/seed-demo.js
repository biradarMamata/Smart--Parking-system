require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");
const ParkingLot = require("../models/parkinglot");
const ParkingSlot = require("../models/parkingslot");
const Booking = require("../models/booking");

const demoLots = [
    {
        demoKey: "demo-central-station",
        name: "Central Station Plaza",
        address: "100 Central Station Road",
        description: "Covered central-city parking with car, bike, and EV spaces.",
        amenities: ["Covered parking", "EV charging"],
        accessibleParking: true,
        isActive: true,
        slots: [
            ["A-01", "car", true], ["A-02", "car", true], ["A-03", "car", true],
            ["A-04", "car", true], ["A-05", "car", true], ["A-06", "car", true],
            ["B-01", "bike", true], ["B-02", "bike", true],
            ["EV-01", "ev", true], ["EV-02", "ev", true],
            ["A-07", "car", false], ["EV-03", "ev", false],
        ],
    },
    {
        demoKey: "demo-riverside",
        name: "Riverside Garage",
        address: "45 Riverwalk Avenue",
        description: "Secure riverside garage close to offices and public transport.",
        amenities: ["Covered parking"],
        accessibleParking: false,
        isActive: true,
        slots: [
            ["R-01", "car", true], ["R-02", "car", true], ["R-03", "car", true],
            ["R-04", "car", true], ["R-05", "bike", true], ["R-06", "bike", true],
            ["R-EV-01", "ev", true], ["R-EV-02", "ev", true], ["R-07", "car", false],
        ],
    },
    {
        demoKey: "demo-downtown-ev",
        name: "Downtown EV Hub",
        address: "21 Market Square",
        description: "EV-focused parking with accessible charging spaces.",
        amenities: ["EV charging", "Covered parking"],
        accessibleParking: true,
        isActive: true,
        slots: [
            ["EV-A", "ev", true], ["EV-B", "ev", true], ["EV-C", "ev", true],
            ["EV-D", "ev", true], ["EV-E", "ev", true], ["EV-F", "ev", false],
        ],
    },
    {
        demoKey: "demo-legacy-airport",
        name: "Legacy Airport Garage",
        address: "8 Old Terminal Way",
        description: "Former terminal parking facility.",
        amenities: [],
        accessibleParking: false,
        isActive: false,
        slots: [
            ["L-01", "car", false], ["L-02", "car", false],
            ["L-03", "bike", false], ["L-04", "ev", false],
        ],
    },
];

const undoDemoData = async () => {
    const demoLots = await ParkingLot.find({ demoData: true }).select("_id name").lean();
    const lotIds = demoLots.map((lot) => lot._id);

    if (!lotIds.length) {
        console.log("No demo parking facilities found.");
        return;
    }

    const demoSlots = await ParkingSlot.find({ demoData: true, parkingLot: { $in: lotIds } }).select("_id").lean();
    const slotIds = demoSlots.map((slot) => slot._id);
    const bookingCount = slotIds.length
        ? await Booking.countDocuments({ parkingSlot: { $in: slotIds } })
        : 0;

    if (bookingCount > 0) {
        console.log(`Undo blocked: ${bookingCount} booking(s) still reference demo slots.`);
        console.log("Cancel or complete them through the app before running undo.");
        return;
    }

    const slotResult = await ParkingSlot.deleteMany({ demoData: true, parkingLot: { $in: lotIds } });
    const lotResult = await ParkingLot.deleteMany({ demoData: true, _id: { $in: lotIds } });
    console.log(`Removed ${lotResult.deletedCount} demo facility/facilities and ${slotResult.deletedCount} demo slot(s).`);
};

const seedDemoData = async () => {
    let createdLots = 0;
    let updatedLots = 0;
    let createdSlots = 0;
    let updatedSlots = 0;

    for (const definition of demoLots) {
        const existing = await ParkingLot.findOne({ demoData: true, demoKey: definition.demoKey });
        const lot = await ParkingLot.findOneAndUpdate(
            { demoData: true, demoKey: definition.demoKey },
            {
                $set: {
                    demoData: true,
                    demoKey: definition.demoKey,
                    name: definition.name,
                    address: definition.address,
                    description: definition.description,
                    amenities: definition.amenities,
                    accessibleParking: definition.accessibleParking,
                    totalSlots: definition.slots.filter(([, , isActive]) => isActive).length,
                    isActive: definition.isActive,
                },
            },
            { upsert: true, returnDocument: "after", setDefaultsOnInsert: true, runValidators: true }
        );

        if (existing) updatedLots += 1;
        else createdLots += 1;

        const desiredSlotKeys = [];
        for (const [slotNumber, vehicleType, isActive] of definition.slots) {
            const demoKey = `${definition.demoKey}:${slotNumber}`;
            desiredSlotKeys.push(demoKey);
            const existingSlot = await ParkingSlot.findOne({ demoData: true, demoKey });
            await ParkingSlot.findOneAndUpdate(
                { demoData: true, demoKey },
                {
                    $set: {
                        demoData: true,
                        demoKey,
                        parkingLot: lot._id,
                        slotNumber,
                        vehicleType,
                        isActive,
                    },
                },
                { upsert: true, returnDocument: "after", setDefaultsOnInsert: true, runValidators: true }
            );

            if (existingSlot) updatedSlots += 1;
            else createdSlots += 1;
        }

        await ParkingSlot.updateMany(
            {
                demoData: true,
                parkingLot: lot._id,
                demoKey: { $nin: desiredSlotKeys },
            },
            { $set: { isActive: false } }
        );
    }

    console.log(`Demo seed complete: ${createdLots} created, ${updatedLots} updated facilities.`);
    console.log(`Demo slots: ${createdSlots} created, ${updatedSlots} updated.`);
};

const main = async () => {
    await connectDB();
    try {
        if (process.argv.includes("--undo")) {
            await undoDemoData();
        } else {
            await seedDemoData();
        }
    } finally {
        await mongoose.disconnect();
    }
};

main().catch((error) => {
    console.error("Demo data workflow failed:", error.message);
    process.exitCode = 1;
});
