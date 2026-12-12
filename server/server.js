const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
require("dotenv").config();

const connectDB = require("./config/db");
const authRoutes = require("./routes/authroutes");
const parkingRoutes = require("./routes/parkingroute");
const bookingRoutes = require("./routes/bookingroutes");
const adminRoutes = require("./routes/adminroutes");
const { notFound, errorHandler } = require("./middleware/errormiddleware");

const app = express();

const allowedOrigins = process.env.CLIENT_URL
    ? process.env.CLIENT_URL.split(",").map((origin) => origin.trim()).filter(Boolean)
    : [];
if (process.env.NODE_ENV === "production" && !allowedOrigins.length) {
    throw new Error("CLIENT_URL must contain at least one frontend origin in production.");
}
if (process.env.NODE_ENV === "production" && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) {
    throw new Error("JWT_SECRET must be at least 32 characters in production.");
}

const localOriginAliases = process.env.NODE_ENV === "production" ? [] : allowedOrigins.flatMap((origin) => {
    const url = new URL(origin);
    if (url.hostname === "localhost") {
        url.hostname = "127.0.0.1";
        return [url.origin];
    }
    if (url.hostname === "127.0.0.1") {
        url.hostname = "localhost";
        return [url.origin];
    }
    return [];
});
const corsOrigins = [...new Set([...allowedOrigins, ...localOriginAliases])];
app.use(cors({
    origin: (origin, callback) => {
        if (!origin || (!corsOrigins.length && process.env.NODE_ENV !== "production") || corsOrigins.includes(origin)) {
            return callback(null, true);
        }
        return callback(null, false);
    },
}));
app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
}));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

app.get("/", (req, res) => {
    res.json({ success: true, message: "Smart Parking Backend is Running!" });
});

app.get("/api/health", (req, res) => {
    const connected = require("mongoose").connection.readyState === 1;
    return res.status(connected ? 200 : 503).json({
        success: connected,
        database: connected ? "connected" : "disconnected",
    });
});

app.use("/api/auth", authRoutes);
app.use("/api/parking", parkingRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/admin", adminRoutes);
app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

const startServer = async () => {
    try {
        await connectDB();
        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });
    } catch (error) {
        console.error("Server startup failed:", error.message);
        process.exitCode = 1;
    }
};

if (require.main === module) {
    startServer();
}

module.exports = { app, startServer };