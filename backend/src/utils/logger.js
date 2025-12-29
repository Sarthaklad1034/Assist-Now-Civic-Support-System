// backend/src/utils/logger.js

const winston = require("winston");
const path = require("path");
const fs = require("fs");

/**
 * Winston Logger Configuration
 * Provides structured logging with multiple transports
 */

// Create logs directory if it doesn't exist
const logsDir = path.join(__dirname, "../../logs");
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

// Define log format
const logFormat = winston.format.combine(
  winston.format.timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
  winston.format.errors({ stack: true }),
  winston.format.splat(),
  winston.format.json()
);

// Console format for development (colorized and readable)
const consoleFormat = winston.format.combine(
  winston.format.colorize(),
  winston.format.timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
  winston.format.printf(({ timestamp, level, message, ...meta }) => {
    let msg = `${timestamp} [${level}]: ${message}`;

    // Add metadata if exists
    if (Object.keys(meta).length > 0) {
      msg += `\n${JSON.stringify(meta, null, 2)}`;
    }

    return msg;
  })
);

// Define log levels
const levels = {
  error: 0,
  warn: 1,
  info: 2,
  http: 3,
  debug: 4,
};

// Define log colors
const colors = {
  error: "red",
  warn: "yellow",
  info: "green",
  http: "magenta",
  debug: "blue",
};

winston.addColors(colors);

// Create the logger instance
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || "info",
  levels,
  format: logFormat,
  defaultMeta: {
    service: "civic-support-system",
    environment: process.env.NODE_ENV || "development",
  },
  transports: [
    // Write all logs with level 'error' and below to error.log
    new winston.transports.File({
      filename: path.join(logsDir, "error.log"),
      level: "error",
      maxsize: 5242880, // 5MB
      maxFiles: 5,
    }),

    // Write all logs with level 'warn' and below to warn.log
    new winston.transports.File({
      filename: path.join(logsDir, "warn.log"),
      level: "warn",
      maxsize: 5242880, // 5MB
      maxFiles: 5,
    }),

    // Write all logs to combined.log
    new winston.transports.File({
      filename: path.join(logsDir, "combined.log"),
      maxsize: 10485760, // 10MB
      maxFiles: 10,
    }),

    // Write HTTP logs separately
    new winston.transports.File({
      filename: path.join(logsDir, "http.log"),
      level: "http",
      maxsize: 5242880, // 5MB
      maxFiles: 5,
    }),
  ],
  exceptionHandlers: [
    new winston.transports.File({
      filename: path.join(logsDir, "exceptions.log"),
    }),
  ],
  rejectionHandlers: [
    new winston.transports.File({
      filename: path.join(logsDir, "rejections.log"),
    }),
  ],
});

// Add console transport for development
if (process.env.NODE_ENV !== "production") {
  logger.add(
    new winston.transports.Console({
      format: consoleFormat,
      level: "debug",
    })
  );
}

// Add console transport for production (only errors and warnings)
if (process.env.NODE_ENV === "production") {
  logger.add(
    new winston.transports.Console({
      format: consoleFormat,
      level: "warn",
    })
  );
}

/**
 * Stream object for Morgan HTTP logger
 * Redirects Morgan logs to Winston
 */
logger.stream = {
  write: (message) => {
    logger.http(message.trim());
  },
};

/**
 * Log HTTP Request
 */
logger.logRequest = (req, res, responseTime) => {
  logger.http({
    method: req.method,
    url: req.originalUrl,
    status: res.statusCode,
    responseTime: `${responseTime}ms`,
    ip: req.ip,
    userAgent: req.get("user-agent"),
    userId: req.user ? req.user.id : "unauthenticated",
  });
};

/**
 * Log Authentication Events
 */
logger.logAuth = (event, userId, details = {}) => {
  logger.info({
    type: "authentication",
    event,
    userId,
    timestamp: new Date().toISOString(),
    ...details,
  });
};

/**
 * Log Complaint Events
 */
logger.logComplaint = (event, complaintId, userId, details = {}) => {
  logger.info({
    type: "complaint",
    event,
    complaintId,
    userId,
    timestamp: new Date().toISOString(),
    ...details,
  });
};

/**
 * Log Department Events
 */
logger.logDepartment = (event, departmentId, userId, details = {}) => {
  logger.info({
    type: "department",
    event,
    departmentId,
    userId,
    timestamp: new Date().toISOString(),
    ...details,
  });
};

/**
 * Log Database Events
 */
logger.logDatabase = (event, details = {}) => {
  logger.info({
    type: "database",
    event,
    timestamp: new Date().toISOString(),
    ...details,
  });
};

/**
 * Log Security Events
 */
logger.logSecurity = (event, severity, details = {}) => {
  const logLevel = severity === "high" ? "error" : "warn";
  logger[logLevel]({
    type: "security",
    event,
    severity,
    timestamp: new Date().toISOString(),
    ...details,
  });
};

/**
 * Log Performance Metrics
 */
logger.logPerformance = (operation, duration, details = {}) => {
  logger.debug({
    type: "performance",
    operation,
    duration: `${duration}ms`,
    timestamp: new Date().toISOString(),
    ...details,
  });
};

/**
 * Log AI Routing Events
 */
logger.logAIRouting = (complaintId, department, confidence, details = {}) => {
  logger.info({
    type: "ai_routing",
    complaintId,
    department,
    confidence: `${confidence}%`,
    timestamp: new Date().toISOString(),
    ...details,
  });
};

/**
 * Log Notification Events
 */
logger.logNotification = (event, userId, channel, details = {}) => {
  logger.info({
    type: "notification",
    event,
    userId,
    channel,
    timestamp: new Date().toISOString(),
    ...details,
  });
};

/**
 * Log File Upload Events
 */
logger.logFileUpload = (userId, fileType, fileSize, success, details = {}) => {
  logger.info({
    type: "file_upload",
    userId,
    fileType,
    fileSize: `${fileSize} bytes`,
    success,
    timestamp: new Date().toISOString(),
    ...details,
  });
};

/**
 * Development Helper - Pretty Print Objects
 */
logger.prettyPrint = (obj, label = "Object") => {
  if (process.env.NODE_ENV === "development") {
    console.log(`\n========== ${label} ==========`);
    console.log(JSON.stringify(obj, null, 2));
    console.log("================================\n");
  }
};

/**
 * Create child logger with additional metadata
 */
logger.child = (metadata) => {
  return logger.child(metadata);
};

module.exports = logger;
