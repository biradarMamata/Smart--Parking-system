const User = require("../models/user");

const addNotification = async ({ userId, type, title, message, bookingId }) => {
    return User.updateOne(
        { _id: userId },
        {
            $push: {
                notifications: {
                    $each: [{ type, title, message, booking: bookingId || null }],
                    $slice: -50,
                },
            },
        }
    );
};

module.exports = { addNotification };
