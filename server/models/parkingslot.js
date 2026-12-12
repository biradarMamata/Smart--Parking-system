
const mongoose = require("mongoose");

const parkingSlotSchema = new mongoose.Schema(
  {
    slotNumber: {
      type: String,
      required: true,
      trim: true,
      maxlength: 30,
    },

    parkingLot: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ParkingLot",
      required: true,
    },

    vehicleType: {
      type: String,
      enum: ["car", "bike", "ev"],
      required: true,
    },
    floor: {
      type: String,
      trim: true,
      maxlength: 30,
      default: "Ground",
    },
    section: {
      type: String,
      trim: true,
      maxlength: 30,
      default: "",
    },
    maintenanceMode: {
      type: Boolean,
      default: false,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
    demoData: {
      type: Boolean,
      default: false,
      select: false,
    },
    demoKey: {
      type: String,
      default: null,
      select: false,
    },
    reservationVersion: {
      type: Number,
      default: 0,
      select: false,
    },
    reservationLockOwner: {
      type: String,
      default: null,
      select: false,
    },
    reservationLockExpiresAt: {
      type: Date,
      default: null,
      select: false,
    },
  },
  {
    timestamps: true,
  }
);

parkingSlotSchema.index({ parkingLot: 1, slotNumber: 1 }, { unique: true });

module.exports = mongoose.model("ParkingSlot", parkingSlotSchema);
