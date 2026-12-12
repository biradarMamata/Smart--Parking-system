
const mongoose = require("mongoose");

const bookingSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    parkingSlot: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ParkingSlot",
      required: true,
    },

    startTime: {
      type: Date,
      required: true,
    },

    endTime: {
      type: Date,
      required: true,
    },

    status: {
      type: String,
      enum: ["pending_payment", "confirmed", "checked_in", "checked_out", "cancelled", "expired", "completed"],
      default: "pending_payment",
    },
    vehicleType: {
      type: String,
      enum: ["car", "bike", "ev"],
      default: null,
    },
    vehicleRegistration: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
    },
    amount: {
      type: Number,
      min: 0,
      default: 0,
    },
    currency: {
      type: String,
      default: "INR",
    },
    holdExpiresAt: {
      type: Date,
      default: null,
    },
    checkedInAt: {
      type: Date,
      default: null,
    },
    checkedOutAt: {
      type: Date,
      default: null,
    },

    bookingReference: {
      type: String,
      unique: true,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

bookingSchema.index({ parkingSlot: 1, status: 1, startTime: 1, endTime: 1 });
bookingSchema.index({ user: 1, startTime: -1 });

bookingSchema.pre("validate", function () {
  if (this.startTime && this.endTime && this.endTime <= this.startTime) {
    this.invalidate("endTime", "Reservation end time must be after its start time.");
  }
});

module.exports = mongoose.model("Booking", bookingSchema);
