const express = require("express");
const { listUsers, updateUserRole, listPayments } = require("../controllers/admincontroller");
const { protect, adminOnly } = require("../middleware/authmiddleware");

const router = express.Router();

router.use(protect, adminOnly);
router.get("/users", listUsers);
router.get("/payments", listPayments);
router.patch("/users/:userId/role", updateUserRole);

module.exports = router;
