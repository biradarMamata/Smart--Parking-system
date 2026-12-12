const notFound = (req, res, next) => {
    const error = new Error(`Route not found: ${req.method} ${req.originalUrl}`);
    error.statusCode = 404;
    next(error);
};

const errorHandler = (error, req, res, next) => {
    if (res.headersSent) {
        return next(error);
    }

    let statusCode = error.statusCode || error.status || 500;
    let message = error.message || "An unexpected server error occurred.";

    if (error.name === "ValidationError") {
        statusCode = 400;
        message = Object.values(error.errors).map((item) => item.message).join(" ");
    } else if (error.name === "CastError") {
        statusCode = 400;
        message = "A supplied identifier or value is invalid.";
    } else if (error.code === 11000) {
        statusCode = 409;
        message = "A record with that unique value already exists.";
    }

    if (statusCode >= 500) {
        console.error(error);
        message = "An unexpected server error occurred.";
    }
    return res.status(statusCode).json({ success: false, message });
};

module.exports = { notFound, errorHandler };