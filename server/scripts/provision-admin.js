require("dotenv").config();
const bcrypt = require("bcryptjs");
const connectDB = require("../config/db");
const User = require("../models/user");

const provision = async () => {
    const name = process.env.INITIAL_ADMIN_NAME || "Administrator";
    const email = process.env.INITIAL_ADMIN_EMAIL;
    const password = process.env.INITIAL_ADMIN_PASSWORD;
    if (!email || !password) {
        throw new Error("Set INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD before running this command.");
    }
    if (password.length < 12) throw new Error("INITIAL_ADMIN_PASSWORD must be at least 12 characters.");

    await connectDB();
    const existing = await User.findOne({ email: email.toLowerCase().trim() });
    if (existing) {
        existing.role = "admin";
        await existing.save();
        console.log(`Administrator access granted to ${existing.email}`);
    } else {
        const created = await User.create({
            name,
            email,
            password: await bcrypt.hash(password, 12),
            role: "admin",
        });
        console.log(`Administrator account created for ${created.email}`);
    }
    process.exit(0);
};

provision().catch((error) => {
    console.error("Administrator provisioning failed:", error.message);
    process.exit(1);
});
