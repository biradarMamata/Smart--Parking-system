const httpError = require("./httpError");

const parseBookingInterval = (startValue, endValue, now = new Date()) => {
    const startTime = new Date(startValue);
    const endTime = new Date(endValue);

    if (!startValue || !endValue || Number.isNaN(startTime.getTime()) || Number.isNaN(endTime.getTime())) {
        throw httpError(400, "Provide valid startTime and endTime values.");
    }
    if (startTime <= now) {
        throw httpError(400, "A reservation must start in the future.");
    }
    if (endTime <= startTime) {
        throw httpError(400, "Reservation end time must be after its start time.");
    }

    return { startTime, endTime };
};

const intervalsOverlap = (firstStart, firstEnd, secondStart, secondEnd) =>
    firstStart < secondEnd && firstEnd > secondStart;

module.exports = { parseBookingInterval, intervalsOverlap };
