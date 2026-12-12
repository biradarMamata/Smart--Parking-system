const express = require("express");
const {
    create,
    listMine,
    getOne,
    cancel,
    listAll,
    updateStatus,
    simulatePayment,
} = require("../controllers/bookingcontroller");
const { protect, adminOnly } = require("../middleware/authmiddleware");

const router = express.Router();

router.use(protect);
router.get("/", listMine);
router.post("/", create);
router.post("/:id/payment", simulatePayment);
router.get("/admin/all", adminOnly, listAll);
router.patch("/:id/cancel", cancel);
router.patch("/:id/status", adminOnly, updateStatus);
router.get("/:id", getOne);

module.exports = router;