const test = require("node:test");
const assert = require("node:assert/strict");
const { parseBookingInterval, intervalsOverlap } = require("../util/bookingTime");
const { availabilityWindow } = require("../controllers/parkingcontroller");

const now = new Date("2030-01-01T10:00:00.000Z");

test("accepts a future booking interval", () => {
    const result = parseBookingInterval(
        "2030-01-01T11:00:00.000Z",
        "2030-01-01T12:00:00.000Z",
        now
    );
    assert.equal(result.startTime.toISOString(), "2030-01-01T11:00:00.000Z");
    assert.equal(result.endTime.toISOString(), "2030-01-01T12:00:00.000Z");
});

test("rejects a reservation that starts in the past", () => {
    assert.throws(
        () => parseBookingInterval("2030-01-01T09:00:00.000Z", "2030-01-01T12:00:00.000Z", now),
        { statusCode: 400 }
    );
});

test("rejects an interval whose end is not after its start", () => {
    assert.throws(
        () => parseBookingInterval("2030-01-01T11:00:00.000Z", "2030-01-01T11:00:00.000Z", now),
        { statusCode: 400 }
    );
});

test("rejects missing or unparseable dates", () => {
    assert.throws(() => parseBookingInterval("", "invalid", now), { statusCode: 400 });
});

test("detects overlapping intervals", () => {
    const overlap = intervalsOverlap(
        new Date("2030-01-01T11:00:00Z"),
        new Date("2030-01-01T13:00:00Z"),
        new Date("2030-01-01T12:00:00Z"),
        new Date("2030-01-01T14:00:00Z")
    );
    assert.equal(overlap, true);
});

test("allows adjacent intervals", () => {
    const overlap = intervalsOverlap(
        new Date("2030-01-01T11:00:00Z"),
        new Date("2030-01-01T12:00:00Z"),
        new Date("2030-01-01T12:00:00Z"),
        new Date("2030-01-01T13:00:00Z")
    );
    assert.equal(overlap, false);
});

test("rejects an availability window with only one boundary", () => {
    assert.throws(
        () => availabilityWindow({ from: "2030-01-01T11:00:00.000Z" }),
        { statusCode: 400 }
    );
});

test("rejects an availability window whose end is not after its start", () => {
    assert.throws(
        () => availabilityWindow({
            from: "2030-01-01T12:00:00.000Z",
            to: "2030-01-01T11:00:00.000Z",
        }),
        { statusCode: 400 }
    );
});

test("creates a short default availability window when no boundaries are supplied", () => {
    const result = availabilityWindow({});
    assert.equal(result.to.getTime() - result.from.getTime(), 60_000);
});
