
const mongoose = require("mongoose");

const parkingLotSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    address: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },

    totalSlots: {
      type: Number,
      required: true,
      min: 0,
      max: 250,
    },

    description: {
      type: String,
      default: "",
    },

    amenities: {
      type: [String],
      default: [],
    },

    accessibleParking: {
      type: Boolean,
      default: false,
    },
    operatingHours: {
      type: String,
      default: "24 hours",
      trim: true,
      maxlength: 100,
    },
    vehicleTypes: {
      type: [String],
      enum: ["car", "bike", "ev"],
      default: ["car", "bike", "ev"],
    },
    hourlyRates: {
      type: Map,
      of: { type: Number, min: 0, max: 100000 },
      default: { car: 40, bike: 20, ev: 50 },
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
  },
  {
    timestamps: true,
  }
);

parkingLotSchema.index({ isActive: 1, name: 1 });

module.exports = mongoose.model("ParkingLot", parkingLotSchema);
