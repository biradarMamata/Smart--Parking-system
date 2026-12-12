require("dotenv").config({ quiet: true });

const assert = require("node:assert/strict");
const { randomUUID } = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const Booking = require("../models/booking");
const ParkingLot = require("../models/parkinglot");
const ParkingSlot = require("../models/parkingslot");
const User = require("../models/user");
const Payment = require("../models/payment");
const connectDB = require("../config/db");
const { app } = require("../server");

if (!process.argv.includes("--confirm-demo-db")) {
    throw new Error("This integration test writes temporary QA data. Re-run with --confirm-demo-db.");
}

const email = `qa-integration-${randomUUID()}@example.test`;
const password = `QA-${randomUUID()}-aA9!`;
const facilityName = `[QA] Temporary facility ${randomUUID()}`;
let qaUserId;
let qaLotId;
let passed = 0;
let server;

const verify = (condition, message) => {
    assert.ok(condition, message);
    passed += 1;
};

const request = async (baseUrl, path, options = {}) => {
    const headers = {};
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    if (options.token) headers.Authorization = `Bearer ${options.token}`;
    if (options.rawToken) headers.Authorization = `Bearer ${options.rawToken}`;
    const response = await fetch(`${baseUrl}${path}`, {
        method: options.method || "GET",
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    const payload = await response.json();
    return { status: response.status, payload };
};

const expectStatus = async (baseUrl, path, expected, options = {}) => {
    const result = await request(baseUrl, path, options);
    assert.equal(result.status, expected, `${options.method || "GET"} ${path}: ${result.payload.message || "unexpected response"}`);
    passed += 1;
    return result;
};

const windowForTest = () => {
    const start = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
    start.setUTCMinutes(0, 0, 0);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    return { start, end };
};

const cleanup = async () => {
    const testUser = qaUserId
        ? await User.findById(qaUserId).select("_id")
        : await User.findOne({ email }).select("_id");
    const testLot = qaLotId
        ? await ParkingLot.findById(qaLotId).select("_id")
        : await ParkingLot.findOne({ name: facilityName }).select("_id");

    if (testLot) {
        const slots = await ParkingSlot.find({ parkingLot: testLot._id }).select("_id").lean();
        const slotIds = slots.map((slot) => slot._id);
        if (slotIds.length) {
            const qaBookings = await Booking.find({ parkingSlot: { $in: slotIds } }).select("_id").lean();
            await Payment.deleteMany({ booking: { $in: qaBookings.map((booking) => booking._id) } });
            await Booking.deleteMany({ parkingSlot: { $in: slotIds } });
        }
        await ParkingSlot.deleteMany({ parkingLot: testLot._id });
        await ParkingLot.deleteOne({ _id: testLot._id });
    }

    if (testUser) {
        const qaBookings = await Booking.find({ user: testUser._id }).select("_id").lean();
        await Payment.deleteMany({ booking: { $in: qaBookings.map((booking) => booking._id) } });
        await Booking.deleteMany({ user: testUser._id });
        await User.deleteOne({ _id: testUser._id });
    }
};

const run = async () => {
    if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is required to run integration tests.");
    await connectDB();
    server = app.listen(0, "127.0.0.1");
    await new Promise((resolve, reject) => {
        server.once("listening", resolve);
        server.once("error", reject);
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

    try {
        const health = await expectStatus(baseUrl, "/health", 200);
        verify(health.payload.database === "connected", "health reports a connected database");
        await mongoose.disconnect();
        const unavailableHealth = await expectStatus(baseUrl, "/health", 503);
        verify(unavailableHealth.payload.success === false, "health reports database unavailability");
        await connectDB();
        await expectStatus(baseUrl, "/health", 200);

        const registration = await expectStatus(baseUrl, "/auth/register", 201, {
            method: "POST",
            body: { name: "Temporary Integration QA", email, password },
        });
        qaUserId = registration.payload.user.id;
        const token = registration.payload.token;
        verify(Boolean(token), "registration returns a JWT");
        verify(!("password" in registration.payload.user), "auth response does not expose a password");
        const storedUser = await User.findById(qaUserId).select("password");
        verify(
            storedUser.password !== password && await bcrypt.compare(password, storedUser.password),
            "registered password is stored as a bcrypt hash"
        );
        await expectStatus(baseUrl, "/auth/register", 409, {
            method: "POST",
            body: { name: "Temporary Integration QA", email, password },
        });
        await expectStatus(baseUrl, "/auth/login", 401, {
            method: "POST",
            body: { email, password: "incorrect-password" },
        });
        const login = await expectStatus(baseUrl, "/auth/login", 200, {
            method: "POST",
            body: { email, password },
        });
        const userToken = login.payload.token;
        const profile = await expectStatus(baseUrl, "/auth/me", 200, { token: userToken });
        verify(profile.payload.user.email === email, "profile restoration returns the test user");
        verify(
            Array.isArray(profile.payload.user.vehicles) && Array.isArray(profile.payload.user.favoriteParkingLots),
            "profile includes empty vehicle and favorite collections"
        );
        await expectStatus(baseUrl, "/auth/me", 403, {
            method: "PATCH",
            token: userToken,
            body: { currentPassword: "wrong-password", newPassword: `${password}-updated` },
        });
        const passwordUpdate = await expectStatus(baseUrl, "/auth/me", 200, {
            method: "PATCH",
            token: userToken,
            body: { name: "Updated Integration QA", currentPassword: password, newPassword: `${password}-updated` },
        });
        verify(passwordUpdate.payload.user.name === "Updated Integration QA", "profile name can be updated");
        const updatedPassword = await User.findById(qaUserId).select("password");
        verify(
            await bcrypt.compare(`${password}-updated`, updatedPassword.password),
            "password update stores a new bcrypt hash"
        );
        const vehicle = await expectStatus(baseUrl, "/auth/me/vehicles", 201, {
            method: "POST",
            token: userToken,
            body: { label: "Daily car", registrationNumber: " qa-123 ", vehicleType: "car" },
        });
        const vehicleId = vehicle.payload.vehicles[0]._id;
        verify(vehicle.payload.vehicles[0].registrationNumber === "QA-123", "vehicle registration is normalized");
        await expectStatus(baseUrl, "/auth/me/vehicles", 409, {
            method: "POST",
            token: userToken,
            body: { label: "Duplicate", registrationNumber: "qa-123", vehicleType: "car" },
        });
        await expectStatus(baseUrl, `/auth/me/vehicles/${vehicleId}`, 200, {
            method: "PATCH",
            token: userToken,
            body: { label: "Commuter car", vehicleType: "ev" },
        });
        await expectStatus(baseUrl, `/auth/me/vehicles/${vehicleId}`, 200, {
            method: "DELETE",
            token: userToken,
        });
        const expiredToken = jwt.sign({ id: qaUserId, role: "user" }, process.env.JWT_SECRET, { expiresIn: -1 });
        await expectStatus(baseUrl, "/auth/me", 401, { rawToken: expiredToken });
        await expectStatus(baseUrl, "/bookings/admin/all", 401);
        await expectStatus(baseUrl, "/parking/admin/lots", 403, { token: userToken });
        await expectStatus(baseUrl, "/bookings/admin/all", 403, { token: userToken });
        await expectStatus(baseUrl, "/admin/users", 403, { token: userToken });
        await expectStatus(baseUrl, "/parking/lots/not-an-id", 400);
        await expectStatus(baseUrl, "/parking/lots?vehicleType=plane", 400);
        await expectStatus(baseUrl, "/parking/lots?from=invalid", 400);
        await expectStatus(baseUrl, "/bookings", 200, { token: userToken });

        const publicLots = await expectStatus(baseUrl, "/parking/lots", 200);
        verify(
            publicLots.payload.lots.every((lot) => !Object.prototype.hasOwnProperty.call(lot, "demoData")),
            "public facility response does not expose demo markers"
        );
        verify(publicLots.payload.lots.some((lot) => lot.isSampleData === true), "seeded facilities are explicitly identified as sample data");
        const demoLots = await ParkingLot.find({ demoData: true, isActive: true }).sort({ name: 1 }).lean();
        verify(demoLots.length > 0, "demo facilities are seeded");
        const favoriteLotId = String(demoLots[0]._id);
        await expectStatus(baseUrl, `/auth/me/favorites/${favoriteLotId}`, 201, { method: "POST", token: userToken });
        await expectStatus(baseUrl, `/auth/me/favorites/${favoriteLotId}`, 201, { method: "POST", token: userToken });
        const favorites = await expectStatus(baseUrl, "/auth/me/favorites", 200, { token: userToken });
        verify(favorites.payload.favorites.some((lot) => lot._id === favoriteLotId), "favorite facility can be retrieved");
        await expectStatus(baseUrl, `/auth/me/favorites/${favoriteLotId}`, 200, {
            method: "DELETE",
            token: userToken,
        });
        const clearedFavorites = await expectStatus(baseUrl, "/auth/me/favorites", 200, { token: userToken });
        verify(clearedFavorites.payload.favorites.length === 0, "favorite facility can be removed");

        const { start, end } = windowForTest();
        const query = `from=${encodeURIComponent(start.toISOString())}&to=${encodeURIComponent(end.toISOString())}`;
        for (const lot of demoLots) {
            const details = await expectStatus(baseUrl, `/parking/lots/${lot._id}?${query}`, 200);
            verify(details.payload.lot._id === String(lot._id), `facility details match ${lot.name}`);
            for (const vehicleType of ["car", "bike", "ev"]) {
                const slots = await expectStatus(
                    baseUrl,
                    `/parking/lots/${lot._id}/slots?${query}&vehicleType=${vehicleType}`,
                    200
                );
                const expected = await ParkingSlot.find({
                    parkingLot: lot._id,
                    isActive: true,
                    vehicleType,
                }).select("_id").lean();
                const returnedIds = slots.payload.slots.map((slot) => slot._id).sort();
                const expectedIds = expected.map((slot) => String(slot._id)).sort();
                assert.deepEqual(returnedIds, expectedIds, `vehicle filter matches slots in ${lot.name}`);
                passed += 1;
                const list = await expectStatus(baseUrl, `/parking/lots?vehicleType=${vehicleType}`, 200);
                const filteredLot = list.payload.lots.find((item) => item._id === String(lot._id));
                assert.equal(filteredLot?.totalSlots || 0, expected.length, `filtered lot count matches ${lot.name}`);
                passed += 1;
            }
        }

        const evLot = demoLots.find((lot) => lot.name.includes("Downtown EV Hub"));
        if (evLot) {
            const empty = await expectStatus(
                baseUrl,
                `/parking/lots/${evLot._id}/slots?${query}&vehicleType=bike`,
                200
            );
            verify(empty.payload.slots.length === 0, "an unsupported facility vehicle filter returns a genuine empty result");
        }

        await User.updateOne({ _id: qaUserId }, { $set: { role: "admin" } });
        const adminInventory = await expectStatus(baseUrl, "/parking/admin/lots", 200, { token: userToken });
        verify(adminInventory.payload.lots.some((lot) => !lot.isActive), "admin inventory includes inactive facilities");
        const adminUsers = await expectStatus(baseUrl, `/admin/users?q=${encodeURIComponent(email)}`, 200, { token: userToken });
        verify(
            adminUsers.payload.users.length === 1 && adminUsers.payload.users[0].email === email
                && !Object.prototype.hasOwnProperty.call(adminUsers.payload.users[0], "password"),
            "admin user search is scoped and excludes passwords"
        );
        await expectStatus(baseUrl, `/admin/users/${qaUserId}/role`, 409, {
            method: "PATCH",
            token: userToken,
            body: { role: "user" },
        });
        await expectStatus(baseUrl, "/bookings/not-an-id/status", 400, {
            method: "PATCH",
            token: userToken,
            body: { status: "cancelled" },
        });
        await expectStatus(baseUrl, "/bookings/507f1f77bcf86cd799439011/status", 400, {
            method: "PATCH",
            token: userToken,
            body: {},
        });

        const createdLot = await expectStatus(baseUrl, "/parking/lots", 201, {
            method: "POST",
            token: userToken,
            body: {
                name: facilityName,
                address: "100 QA Test Avenue",
                description: "Temporary facility created by the integration test.",
                totalSlots: 2,
                vehicleType: "car",
                amenities: ["Covered", "EV charging"],
                accessibleParking: true,
            },
        });
        qaLotId = createdLot.payload.lot._id;
        verify(
            createdLot.payload.lot.accessibleParking && createdLot.payload.lot.amenities.includes("EV charging"),
            "facility supports real accessibility and amenity details"
        );
        const extraSlot = await expectStatus(baseUrl, `/parking/lots/${qaLotId}/slots`, 201, {
            method: "POST",
            token: userToken,
            body: { slotNumber: "QA-EV-01", vehicleType: "ev" },
        });
        const updatedLotName = `${facilityName} Updated`;
        await expectStatus(baseUrl, `/parking/lots/${qaLotId}`, 200, {
            method: "PATCH",
            token: userToken,
            body: {
                name: updatedLotName,
                address: "101 QA Test Avenue",
                description: "Updated test facility.",
                amenities: ["Covered"],
                accessibleParking: false,
            },
        });
        await expectStatus(baseUrl, `/parking/lots/${qaLotId}`, 400, {
            method: "PATCH",
            token: userToken,
            body: { totalSlots: 900 },
        });
        await expectStatus(baseUrl, `/parking/slots/${extraSlot.payload.slot._id}`, 200, {
            method: "PATCH",
            token: userToken,
            body: { slotNumber: "QA-CAR-03", vehicleType: "car" },
        });
        await expectStatus(baseUrl, `/parking/slots/${extraSlot.payload.slot._id}`, 200, {
            method: "DELETE",
            token: userToken,
        });
        const inventoryAfterDeactivate = await expectStatus(baseUrl, "/parking/admin/lots", 200, { token: userToken });
        const inactiveSlot = inventoryAfterDeactivate.payload.lots
            .find((lot) => lot._id === qaLotId)
            .slots.find((slot) => slot._id === extraSlot.payload.slot._id);
        verify(inactiveSlot && !inactiveSlot.isActive && !inactiveSlot.available, "admin can see deactivated slots as inactive");
        await expectStatus(baseUrl, `/parking/slots/${extraSlot.payload.slot._id}`, 200, {
            method: "PATCH",
            token: userToken,
            body: { isActive: true },
        });

        const testSlots = await ParkingSlot.find({ parkingLot: qaLotId, isActive: true, vehicleType: "car" })
            .sort({ slotNumber: 1 })
            .lean();
        assert.ok(testSlots.length >= 3, "test facility has multiple active car slots");
        const firstSlot = testSlots[0];
        const raceSlot = testSlots[1];
        const completedSlot = testSlots[2];
        await expectStatus(baseUrl, `/parking/lots/${qaLotId}`, 200);
        await expectStatus(baseUrl, `/parking/lots/${qaLotId}`, 200, {
            method: "PATCH",
            token: userToken,
            body: { isActive: true },
        });
        await expectStatus(baseUrl, `/parking/lots/${qaLotId}`, 200, {
            method: "DELETE",
            token: userToken,
        });
        await expectStatus(baseUrl, `/parking/lots/${qaLotId}`, 404);
        const inactiveFacilityBooking = await request(baseUrl, "/bookings", {
            method: "POST",
            token: userToken,
            body: {
                lotId: qaLotId,
                slotId: String(firstSlot._id),
                vehicleType: "car",
                startTime: start.toISOString(),
                endTime: end.toISOString(),
            },
        });
        assert.equal(inactiveFacilityBooking.status, 409);
        passed += 1;
        await expectStatus(baseUrl, `/parking/lots/${qaLotId}`, 200, {
            method: "PATCH",
            token: userToken,
            body: { isActive: true },
        });

        await User.updateOne({ _id: qaUserId }, { $set: { role: "user" } });
        await expectStatus(baseUrl, "/parking/admin/lots", 403, { token: userToken });

        const bookingBody = {
            lotId: qaLotId,
            slotId: String(firstSlot._id),
            vehicleType: "car",
            startTime: start.toISOString(),
            endTime: end.toISOString(),
        };
        const createdBooking = await expectStatus(baseUrl, "/bookings", 201, {
            method: "POST",
            token: userToken,
            body: bookingBody,
        });
        const bookingId = createdBooking.payload.booking._id;
        await expectStatus(baseUrl, `/bookings/${bookingId}/payment`, 200, {
            method: "POST",
            token: userToken,
            body: { method: "upi", outcome: "success" },
        });
        verify(/^SP-[A-F0-9]{10}$/.test(createdBooking.payload.booking.bookingReference), "booking reference is generated");
        const notifications = await expectStatus(baseUrl, "/auth/me/notifications", 200, { token: userToken });
        const bookingNotice = notifications.payload.notifications.find((item) => item.booking === bookingId);
        verify(bookingNotice?.type === "booking_confirmed", "booking creation generates a persistent user notification");
        await expectStatus(baseUrl, `/auth/me/notifications/${bookingNotice._id}/read`, 200, {
            method: "PATCH",
            token: userToken,
        });
        const readNotifications = await expectStatus(baseUrl, "/auth/me/notifications", 200, { token: userToken });
        verify(
            readNotifications.payload.notifications.find((item) => item._id === bookingNotice._id)?.readAt,
            "user can mark a notification as read"
        );
        await expectStatus(baseUrl, "/bookings", 200, { token: userToken });
        const overlap = await request(baseUrl, "/bookings", {
            method: "POST",
            token: userToken,
            body: bookingBody,
        });
        assert.equal(overlap.status, 409, "overlapping booking is rejected");
        passed += 1;
        const wrongFacility = await request(baseUrl, "/bookings", {
            method: "POST",
            token: userToken,
            body: { ...bookingBody, lotId: String(demoLots[0]._id) },
        });
        assert.equal(wrongFacility.status, 409);
        passed += 1;
        const wrongVehicle = await request(baseUrl, "/bookings", {
            method: "POST",
            token: userToken,
            body: { ...bookingBody, vehicleType: "ev" },
        });
        assert.equal(wrongVehicle.status, 409);
        passed += 1;
        await expectStatus(baseUrl, "/bookings", 400, {
            method: "POST",
            token: userToken,
            body: { ...bookingBody, startTime: new Date(Date.now() - 60_000).toISOString() },
        });
        await expectStatus(baseUrl, "/bookings", 400, {
            method: "POST",
            token: userToken,
            body: { ...bookingBody, endTime: start.toISOString() },
        });
        const afterCreate = await expectStatus(
            baseUrl,
            `/parking/lots/${qaLotId}/slots?${query}&vehicleType=car`,
            200
        );
        verify(afterCreate.payload.slots.find((slot) => slot._id === String(firstSlot._id))?.available === false, "confirmed booking marks slot reserved");

        const raceBody = { ...bookingBody, slotId: String(raceSlot._id) };
        const race = await Promise.all([
            request(baseUrl, "/bookings", { method: "POST", token: userToken, body: raceBody }),
            request(baseUrl, "/bookings", { method: "POST", token: userToken, body: raceBody }),
        ]);
        assert.equal(race.filter((response) => response.status === 201).length, 1, "one concurrent booking wins");
        assert.equal(race.filter((response) => response.status === 409).length, 1, "the conflicting concurrent booking is rejected");
        passed += 2;
        const winner = race.find((response) => response.status === 201).payload.booking;
        await expectStatus(baseUrl, `/bookings/${winner._id}/payment`, 200, {
            method: "POST",
            token: userToken,
            body: { method: "card", outcome: "success" },
        });
        const winnersInDb = await Booking.countDocuments({
            user: qaUserId,
            parkingSlot: raceSlot._id,
            startTime: start,
            status: "confirmed",
        });
        assert.equal(winnersInDb, 1);
        passed += 1;

        await User.updateOne({ _id: qaUserId }, { $set: { role: "admin" } });
        await expectStatus(baseUrl, `/bookings/${winner._id}/status`, 409, {
            method: "PATCH",
            token: userToken,
            body: { status: "completed" },
        });
        const completionBooking = await expectStatus(baseUrl, "/bookings", 201, {
            method: "POST",
            token: userToken,
            body: { ...bookingBody, slotId: String(completedSlot._id) },
        });
        await expectStatus(baseUrl, `/bookings/${completionBooking.payload.booking._id}/payment`, 200, {
            method: "POST",
            token: userToken,
            body: { method: "wallet", outcome: "success" },
        });
        const completedEnd = new Date(Date.now() - 60_000);
        const completedStart = new Date(completedEnd.getTime() - 60 * 60 * 1000);
        await Booking.updateOne(
            { _id: completionBooking.payload.booking._id, user: qaUserId },
            { $set: { startTime: completedStart, endTime: completedEnd } }
        );
        const markedCompleted = await expectStatus(
            baseUrl,
            `/bookings/${completionBooking.payload.booking._id}/status`,
            200,
            { method: "PATCH", token: userToken, body: { status: "completed" } }
        );
        verify(markedCompleted.payload.booking.status === "completed", "admin can complete an ended reservation");
        const completedWindow = `from=${encodeURIComponent(completedStart.toISOString())}&to=${encodeURIComponent(completedEnd.toISOString())}`;
        const afterCompletion = await expectStatus(
            baseUrl,
            `/parking/lots/${qaLotId}/slots?${completedWindow}&vehicleType=car`,
            200
        );
        verify(afterCompletion.payload.slots.find((slot) => slot._id === String(completedSlot._id))?.available === true, "completed reservation no longer blocks availability");
        await expectStatus(baseUrl, `/bookings/${winner._id}/status`, 200, {
            method: "PATCH",
            token: userToken,
            body: { status: "cancelled" },
        });
        await User.updateOne({ _id: qaUserId }, { $set: { role: "user" } });
        const cancelled = await expectStatus(baseUrl, `/bookings/${bookingId}/cancel`, 200, {
            method: "PATCH",
            token: userToken,
            body: {},
        });
        verify(cancelled.payload.booking.status === "cancelled", "user can cancel an eligible reservation");
        const afterCancel = await expectStatus(
            baseUrl,
            `/parking/lots/${qaLotId}/slots?${query}&vehicleType=car`,
            200
        );
        verify(afterCancel.payload.slots.find((slot) => slot._id === String(firstSlot._id))?.available === true, "cancellation releases slot availability");
        const history = await expectStatus(baseUrl, "/bookings", 200, { token: userToken });
        verify(history.payload.bookings.some((booking) => booking._id === bookingId && booking.status === "cancelled"), "cancelled reservation remains in history");
        verify(
            history.payload.bookings.some((booking) => booking._id === completionBooking.payload.booking._id && booking.status === "completed"),
            "completed reservation remains in history"
        );

        for (let attempt = 0; attempt < 17; attempt += 1) {
            const result = await request(baseUrl, "/auth/login", {
                method: "POST",
                body: { email, password: "incorrect-password" },
            });
            if (attempt < 16) assert.equal(result.status, 401);
            else assert.equal(result.status, 429);
        }
        passed += 17;

        console.log(JSON.stringify({
            result: "PASS",
            assertions: passed,
            demoFacilitiesChecked: demoLots.length,
            concurrencyStatuses: race.map((response) => response.status),
            scenarios: [
                "registration, login, profile and expiry",
                "duplicate account, wrong password and rate limit",
                "profile, password, vehicle, favorite and notifications",
                "authorization and role revocation",
                "facility and vehicle-filter availability",
                "admin facility and slot lifecycle",
                "booking reference, lifecycle and history",
                "overlap, invalid input and inactive inventory",
                "cancellation and availability release",
                "simultaneous conflicting requests",
            ],
        }, null, 2));
    } finally {
        await cleanup();
        if (server?.listening) {
            await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
        }
        await mongoose.disconnect();
    }
};

run().catch((error) => {
    console.error(`Integration QA failed: ${error.message}`);
    process.exitCode = 1;
});
