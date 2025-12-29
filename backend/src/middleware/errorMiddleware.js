// backend/src/middleware/errorMiddleware.js

const logger = require("../utils/logger");
const { errorResponse } = require("../utils/responseHandler");

/**
 * Error Handling Middleware
 * Centralized error handling for the application
 */

/**
 * Custom API Error Class
 */
class APIError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;

    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Not Found Handler
 * Handles 404 errors for undefined routes
 */
const notFound = (req, res, next) => {
  const error = new APIError(`Route not found - ${req.originalUrl}`, 404);
  next(error);
};

/**
 * Global Error Handler
 * Catches all errors and sends appropriate response
 */
const errorHandler = (err, req, res, next) => {
  let error = { ...err };
  error.message = err.message;
  error.statusCode = err.statusCode || 500;

  // Log error details
  logger.error({
    message: err.message,
    stack: err.stack,
    statusCode: error.statusCode,
    path: req.originalUrl,
    method: req.method,
    ip: req.ip,
    userId: req.user ? req.user.id : "unauthenticated",
  });

  // Mongoose Bad ObjectId Error
  if (err.name === "CastError") {
    const message = `Invalid ${err.path}: ${err.value}`;
    error = new APIError(message, 400);
  }

  // Mongoose Duplicate Key Error
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue)[0];
    const message = `${
      field.charAt(0).toUpperCase() + field.slice(1)
    } already exists`;
    error = new APIError(message, 400);
  }

  // Mongoose Validation Error
  if (err.name === "ValidationError") {
    const messages = Object.values(err.errors).map((val) => val.message);
    const message = messages.join(". ");
    error = new APIError(message, 400);
  }

  // JWT Errors
  if (err.name === "JsonWebTokenError") {
    const message = "Invalid token. Please login again.";
    error = new APIError(message, 401);
  }

  if (err.name === "TokenExpiredError") {
    const message = "Token expired. Please login again.";
    error = new APIError(message, 401);
  }

  // Multer File Upload Errors
  if (err.name === "MulterError") {
    if (err.code === "LIMIT_FILE_SIZE") {
      error = new APIError("File too large. Maximum size is 5MB.", 400);
    } else if (err.code === "LIMIT_FILE_COUNT") {
      error = new APIError("Too many files. Maximum is 5 files.", 400);
    } else if (err.code === "LIMIT_UNEXPECTED_FILE") {
      error = new APIError("Unexpected field in file upload.", 400);
    } else {
      error = new APIError(err.message, 400);
    }
  }

  // Cloudinary Upload Errors
  if (err.name === "CloudinaryError") {
    const message = "Image upload failed. Please try again.";
    error = new APIError(message, 500);
  }

  // Database Connection Errors
  if (err.name === "MongoNetworkError" || err.name === "MongoTimeoutError") {
    const message = "Database connection error. Please try again later.";
    error = new APIError(message, 503);
  }

  // Send error response
  return errorResponse(
    res,
    error.message || "Internal Server Error",
    error.statusCode || 500,
    process.env.NODE_ENV === "development"
      ? {
          stack: err.stack,
          error: err,
        }
      : undefined
  );
};

/**
 * Async Handler Wrapper
 * Wraps async route handlers to catch errors
 */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

/**
 * Rate Limit Error Handler
 * Custom handler for rate limit errors
 */
const rateLimitHandler = (req, res) => {
  logger.warn({
    message: "Rate limit exceeded",
    ip: req.ip,
    path: req.originalUrl,
  });

  return errorResponse(res, "Too many requests. Please try again later.", 429);
};

/**
 * CORS Error Handler
 * Handles CORS-related errors
 */
const corsErrorHandler = (err, req, res, next) => {
  if (err.message && err.message.includes("CORS")) {
    logger.error({
      message: "CORS error",
      origin: req.headers.origin,
      path: req.originalUrl,
    });

    return errorResponse(
      res,
      "CORS policy violation. Origin not allowed.",
      403
    );
  }

  next(err);
};

/**
 * Operational Error Handler
 * Distinguishes between operational and programming errors
 */
const isOperationalError = (error) => {
  if (error instanceof APIError) {
    return error.isOperational;
  }
  return false;
};

/**
 * Unhandled Rejection Handler
 * Catches unhandled promise rejections
 */
const unhandledRejectionHandler = () => {
  process.on("unhandledRejection", (reason, promise) => {
    logger.error({
      message: "Unhandled Rejection",
      reason: reason,
      promise: promise,
    });

    // In production, you might want to gracefully shut down
    if (process.env.NODE_ENV === "production") {
      logger.error("Shutting down due to unhandled rejection...");
      process.exit(1);
    }
  });
};

/**
 * Uncaught Exception Handler
 * Catches uncaught exceptions
 */
const uncaughtExceptionHandler = () => {
  process.on("uncaughtException", (error) => {
    logger.error({
      message: "Uncaught Exception",
      error: error.message,
      stack: error.stack,
    });

    // Always exit on uncaught exceptions
    logger.error("Shutting down due to uncaught exception...");
    process.exit(1);
  });
};

/**
 * Graceful Shutdown Handler
 * Handles graceful server shutdown
 */
const gracefulShutdown = (server) => {
  const shutdown = (signal) => {
    logger.info(`${signal} received. Starting graceful shutdown...`);

    server.close(() => {
      logger.info("HTTP server closed.");

      // Close database connections
      require("mongoose").connection.close(false, () => {
        logger.info("MongoDB connection closed.");
        process.exit(0);
      });
    });

    // Force shutdown after 30 seconds
    setTimeout(() => {
      logger.error(
        "Could not close connections in time, forcefully shutting down"
      );
      process.exit(1);
    }, 30000);
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
};

module.exports = {
  APIError,
  notFound,
  errorHandler,
  asyncHandler,
  rateLimitHandler,
  corsErrorHandler,
  isOperationalError,
  unhandledRejectionHandler,
  uncaughtExceptionHandler,
  gracefulShutdown,
};
