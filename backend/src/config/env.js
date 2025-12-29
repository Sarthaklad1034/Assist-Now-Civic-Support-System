// backend/src/config/env.js

require("dotenv").config();

/**
 * Environment Configuration
 * Centralizes all environment variables with validation
 */

/**
 * Validates required environment variables
 * @param {Array} requiredVars - Array of required variable names
 * @throws {Error} - If any required variable is missing
 */
const validateEnvVariables = (requiredVars) => {
    const missing = requiredVars.filter((varName) => !process.env[varName]);

    if (missing.length > 0) {
        throw new Error(
            `Missing required environment variables: ${missing.join(", ")}`
        );
    }
};

// Define required environment variables based on environment
const requiredVars = {
    development: ["PORT", "MONGODB_URI", "JWT_SECRET"],
    production: [
        "PORT",
        "MONGODB_ATLAS_URI",
        "JWT_SECRET",
        "CLOUDINARY_CLOUD_NAME",
        "CLOUDINARY_API_KEY",
        "CLOUDINARY_API_SECRET",
        "FIREBASE_PROJECT_ID",
        "FIREBASE_PRIVATE_KEY",
        "FIREBASE_CLIENT_EMAIL",
    ],
};

// Validate environment variables based on NODE_ENV
const currentEnv = process.env.NODE_ENV || "development";
if (requiredVars[currentEnv]) {
    try {
        validateEnvVariables(requiredVars[currentEnv]);
    } catch (error) {
        console.error(`❌ Environment Configuration Error: ${error.message}`);
        if (currentEnv === "production") {
            process.exit(1);
        }
    }
}

/**
 * Application Configuration Object
 */
const config = {
    // Server Configuration
    server: {
        port: parseInt(process.env.PORT, 10) || 5000,
        env: currentEnv,
        isDevelopment: currentEnv === "development",
        isProduction: currentEnv === "production",
        isTest: currentEnv === "test",
    },

    // Database Configuration
    database: {
        uri: currentEnv === "production" ?
            process.env.MONGODB_ATLAS_URI :
            process.env.MONGODB_URI || "mongodb://localhost:27017/assist-now",
        options: {
            maxPoolSize: 10,
            minPoolSize: 2,
            serverSelectionTimeoutMS: 5000,
            socketTimeoutMS: 45000,
        },
    },

    // JWT Configuration
    jwt: {
        secret: process.env.JWT_SECRET || "your-secret-key-change-in-production",
        expiresIn: process.env.JWT_EXPIRE || "7d",
        refreshSecret: process.env.JWT_REFRESH_SECRET || "your-refresh-secret-key",
        refreshExpiresIn: process.env.JWT_REFRESH_EXPIRE || "30d",
        cookieExpire: parseInt(process.env.JWT_COOKIE_EXPIRE, 10) || 7, // ← ADD THIS LINE
    },

    // Email Configuration (ADD THIS ENTIRE SECTION)
    email: {
        host: process.env.EMAIL_HOST || "",
        port: parseInt(process.env.EMAIL_PORT, 10) || 587,
        secure: process.env.EMAIL_SECURE === "true",
        user: process.env.EMAIL_USER || "",
        password: process.env.EMAIL_PASSWORD || "",
        fromName: process.env.EMAIL_FROM_NAME || "Assist Now Support",
        fromEmail: process.env.EMAIL_FROM_EMAIL || "noreply@assistnow.com",
    },

    // Cloudinary Configuration
    cloudinary: {
        cloudName: process.env.CLOUDINARY_CLOUD_NAME || "",
        apiKey: process.env.CLOUDINARY_API_KEY || "",
        apiSecret: process.env.CLOUDINARY_API_SECRET || "",
    },

    // Firebase Configuration (for Push Notifications)
    firebase: {
        projectId: process.env.FIREBASE_PROJECT_ID || "",
        privateKey: process.env.FIREBASE_PRIVATE_KEY || "",
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL || "",
    },

    // CORS Configuration
    cors: {
        origin: process.env.CORS_ORIGIN ||
            (currentEnv === "production" ?
                ["https://admin.assistnow.com", "https://assistnow.com"] :
                ["http://localhost:3000", "http://localhost:5173"]),
        credentials: true,
    },

    // Rate Limiting Configuration
    rateLimit: {
        windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 15 * 60 * 1000, // 15 minutes
        maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS, 10) || 100,
    },

    // File Upload Configuration
    upload: {
        maxFileSize: parseInt(process.env.MAX_FILE_SIZE, 10) || 5 * 1024 * 1024, // 5MB
        allowedImageTypes: ["image/jpeg", "image/png", "image/jpg", "image/webp"],
        maxFilesPerUpload: parseInt(process.env.MAX_FILES_PER_UPLOAD, 10) || 5,
    },

    // Pagination Configuration
    pagination: {
        defaultLimit: parseInt(process.env.DEFAULT_PAGE_LIMIT, 10) || 20,
        maxLimit: parseInt(process.env.MAX_PAGE_LIMIT, 10) || 100,
    },

    // Logging Configuration
    logging: {
        level: process.env.LOG_LEVEL || (currentEnv === "production" ? "info" : "debug"),
        enableConsole: process.env.LOG_ENABLE_CONSOLE !== "false",
        enableFile: process.env.LOG_ENABLE_FILE === "true",
        directory: process.env.LOG_DIRECTORY || "logs",
    },

    // Security Configuration
    security: {
        bcryptRounds: parseInt(process.env.BCRYPT_ROUNDS, 10) || 12,
        sessionSecret: process.env.SESSION_SECRET || "your-session-secret",
        csrfEnabled: process.env.CSRF_ENABLED === "true",
    },

    // Application URLs
    urls: {
        frontend: process.env.FRONTEND_URL || "http://localhost:3000",
        adminDashboard: process.env.ADMIN_DASHBOARD_URL || "http://localhost:5173",
        api: process.env.API_URL || "http://localhost:5000",
    },

    // Feature Flags
    features: {
        enableAIRouting: process.env.ENABLE_AI_ROUTING === "true",
        enablePushNotifications: process.env.ENABLE_PUSH_NOTIFICATIONS !== "false",
        enableAnalytics: process.env.ENABLE_ANALYTICS !== "false",
    },

    // Department Routing Configuration
    departmentRouting: {
        autoAssign: process.env.AUTO_ASSIGN_DEPARTMENTS !== "false",
        defaultDepartment: process.env.DEFAULT_DEPARTMENT || "General",
        slaThresholdHours: parseInt(process.env.SLA_THRESHOLD_HOURS, 10) || 48,
    },

    // Socket.io Configuration
    socket: {
        enabled: process.env.SOCKET_ENABLED !== "false",
        path: process.env.SOCKET_PATH || "/socket.io",
        pingTimeout: parseInt(process.env.SOCKET_PING_TIMEOUT, 10) || 60000,
        pingInterval: parseInt(process.env.SOCKET_PING_INTERVAL, 10) || 25000,
    },
};

/**
 * Get configuration value by path
 * @param {String} path - Dot-separated path (e.g., 'server.port')
 * @param {*} defaultValue - Default value if path not found
 * @returns {*} - Configuration value
 */
const getConfig = (path, defaultValue = undefined) => {
    const keys = path.split(".");
    let value = config;

    for (const key of keys) {
        if (value && typeof value === "object" && key in value) {
            value = value[key];
        } else {
            return defaultValue;
        }
    }

    return value;
};

/**
 * Check if all required services are configured
 * @returns {Object} - Configuration status for each service
 */
const checkServicesConfiguration = () => {
    return {
        database: !!config.database.uri,
        jwt: !!config.jwt.secret,
        cloudinary:
            !!config.cloudinary.cloudName &&
            !!config.cloudinary.apiKey &&
            !!config.cloudinary.apiSecret,
        firebase:
            !!config.firebase.projectId &&
            !!config.firebase.privateKey &&
            !!config.firebase.clientEmail,
    };
};

/**
 * Display configuration summary
 */
const displayConfigSummary = () => {
    console.log("\n📋 Configuration Summary:");
    console.log(`   Environment: ${config.server.env}`);
    console.log(`   Port: ${config.server.port}`);
    console.log(
        `   Database: ${
      config.database.uri ? "✅ Configured" : "❌ Not configured"
    }`
    );
    console.log(
        `   JWT: ${
      config.jwt.secret !== "your-secret-key-change-in-production"
        ? "✅ Configured"
        : "⚠️  Using default"
    }`
    );
    console.log(
        `   Cloudinary: ${
      config.cloudinary.cloudName ? "✅ Configured" : "❌ Not configured"
    }`
    );
    console.log(
        `   Firebase: ${
      config.firebase.projectId ? "✅ Configured" : "❌ Not configured"
    }`
    );
    console.log("");
};

// Display configuration summary on load (only in development)
if (config.server.isDevelopment) {
    displayConfigSummary();
}

module.exports = {
    config,
    getConfig,
    validateEnvVariables,
    checkServicesConfiguration,
    displayConfigSummary,
};