const express = require("express");
const {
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
} = require("../controllers/parkingcontroller");
const { protect, adminOnly } = require("../middleware/authmiddleware");

const router = express.Router();

router.get("/lots", listLots);
router.get("/admin/lots", protect, adminOnly, listAdminInventory);
router.get("/lots/:lotId/slots", listLotSlots);
router.get("/lots/:id", getLot);

router.post("/lots", protect, adminOnly, createLot);
router.patch("/lots/:id", protect, adminOnly, updateLot);
router.delete("/lots/:id", protect, adminOnly, deactivateLot);
router.post("/lots/:lotId/slots", protect, adminOnly, createSlot);
router.patch("/slots/:slotId", protect, adminOnly, updateSlot);
router.delete("/slots/:slotId", protect, adminOnly, deactivateSlot);

module.exports = router;