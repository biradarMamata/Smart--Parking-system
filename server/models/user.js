
const mongoose = require("mongoose");

const vehicleSchema = new mongoose.Schema({
  label: {
    type: String,
    required: true,
    trim: true,
    maxlength: 40,
  },
  registrationNumber: {
    type: String,
    required: true,
    trim: true,
    uppercase: true,
    maxlength: 20,
  },
  vehicleType: {
    type: String,
    required: true,
    enum: ["car", "bike", "ev"],
  },
}, { timestamps: true });

const notificationSchema = new mongoose.Schema({
  type: {
    type: String,
    required: true,
    enum: ["booking_confirmed", "booking_cancelled", "booking_completed"],
  },
  title: { type: String, required: true, maxlength: 100 },
  message: { type: String, required: true, maxlength: 300 },
  booking: { type: mongoose.Schema.Types.ObjectId, ref: "Booking", default: null },
  readAt: { type: Date, default: null },
}, { timestamps: true });

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    password: {
      type: String,
      required: true,
    },

    role: {
      type: String,
      enum: ["user", "admin"],
      default: "user",
    },
    vehicles: {
      type: [vehicleSchema],
      default: [],
    },
    favoriteParkingLots: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: "ParkingLot",
    }],
    notifications: {
      type: [notificationSchema],
      default: [],
      select: false,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("User", userSchema);
