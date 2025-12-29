// backend/src/index.js

const express = require("express");
const http = require("http");
const cors = require("cors");
const helmet = require("helmet");
const compression = require("compression");
const morgan = require("morgan");
const path = require("path");

// Configuration
const { config } = require("./config/env");

// Logger (load early for error tracking)
const logger = require("./utils/logger");

/**
 * Assist Now - Civic Support System Backend Server
 * Main entry point for the application
 */

// Handle uncaught exceptions FIRST (before any other code)
process.on("uncaughtException", (error) => {
  console.error("\n💥 UNCAUGHT EXCEPTION! Shutting down...");
  console.error("Error Name:", error.name);
  console.error("Error Message:", error.message);
  console.error("Stack Trace:", error.stack);

  if (logger && logger.error) {
    logger.error(`Uncaught Exception: ${error.message}`);
    logger.error(error.stack);
  }

  process.exit(1);
});

// Handle unhandled promise rejections FIRST
process.on("unhandledRejection", (reason, promise) => {
  console.error("\n💥 UNHANDLED REJECTION! Shutting down...");
  console.error("Reason:", reason);
  console.error("Promise:", promise);

  if (logger && logger.error) {
    logger.error(`Unhandled Rejection: ${reason}`);
  }

  process.exit(1);
});

// Initialize Express app
const app = express();

// Create HTTP server
const server = http.createServer(app);

// ==================== MIDDLEWARE ====================

console.log("⚙️  Setting up middleware...");

// Security middleware
app.use(
  helmet({
    contentSecurityPolicy: config.server.isProduction ? undefined : false,
    crossOriginEmbedderPolicy: false,
  })
);

// CORS configuration
app.use(
  cors({
    origin: config.cors.origin,
    credentials: config.cors.credentials,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// Compression middleware
app.use(compression());

// Body parsing middleware
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// Logging middleware (development only)
if (config.server.isDevelopment) {
  app.use(morgan("dev"));
} else {
  app.use(
    morgan("combined", {
      skip: (req, res) => res.statusCode < 400,
    })
  );
}

// Static files (if needed)
const uploadsPath = path.join(__dirname, "../uploads");
app.use("/uploads", express.static(uploadsPath));

console.log("✓ Middleware configured");

// ==================== HEALTH CHECK ====================

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Assist Now - Civic Support System API",
    version: "1.0.0",
    status: "running",
    environment: config.server.env,
    timestamp: new Date().toISOString(),
  });
});

app.get("/health", (req, res) => {
  res.json({
    success: true,
    status: "healthy",
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    environment: config.server.env,
  });
});

// ==================== INITIALIZATION ====================

/**
 * Initialize all services and start the server
 */
const startServer = async () => {
  try {
    console.log("\n🚀 Starting Assist Now Backend Server...\n");

    // Step 1: Connect to MongoDB
    console.log("📊 Connecting to MongoDB...");
    try {
      const { connectDB } = require("./config/database");
      await connectDB();
      console.log("✅ MongoDB connected successfully");
    } catch (dbError) {
      console.error("❌ MongoDB connection failed:", dbError.message);
      throw new Error(`Database connection failed: ${dbError.message}`);
    }

    // Step 2: Verify Cloudinary configuration
    console.log("☁️  Verifying Cloudinary configuration...");
    try {
      const {
        verifyConfig: verifyCloudinaryConfig,
      } = require("./config/cloudinary");
      if (verifyCloudinaryConfig()) {
        console.log("✅ Cloudinary configured successfully");
      } else {
        console.warn("⚠️  Cloudinary not configured - image uploads will fail");
      }
    } catch (cloudinaryError) {
      console.warn(
        "⚠️  Cloudinary verification error:",
        cloudinaryError.message
      );
    }

    // Step 3: Initialize Firebase
    console.log("🔥 Initializing Firebase...");
    try {
      const {
        verifyFirebaseConfig,
        initializeFirebase,
      } = require("./config/firebase");

      if (verifyFirebaseConfig()) {
        initializeFirebase();
        console.log("✅ Firebase initialized successfully");
      } else {
        console.warn(
          "⚠️  Firebase not configured - push notifications will be disabled"
        );
      }
    } catch (firebaseError) {
      console.warn("⚠️  Firebase initialization error:", firebaseError.message);
    }

    // Step 4: Load routes (after database is connected)
    console.log("🛣️  Loading routes...");
    try {
      // Middleware
      const { errorHandler } = require("./middleware/errorMiddleware");
      const { apiRateLimit } = require("./middleware/authMiddleware");

      // Apply rate limiting to all API routes
      app.use("/api", apiRateLimit);

      // Routes
      const authRoutes = require("./routes/authRoutes");
      const complaintRoutes = require("./routes/complaintRoutes");
      const userRoutes = require("./routes/userRoutes");
      const departmentRoutes = require("./routes/departmentRoutes");
      const notificationRoutes = require("./routes/notificationRoutes");
      const analyticsRoutes = require("./routes/analyticsRoutes");

      // API Routes
      app.use("/api/auth", authRoutes);
      app.use("/api/complaints", complaintRoutes);
      app.use("/api/users", userRoutes);
      app.use("/api/departments", departmentRoutes);
      app.use("/api/notifications", notificationRoutes);
      app.use("/api/analytics", analyticsRoutes);

      // 404 handler - Route not found
      app.use((req, res) => {
        res.status(404).json({
          success: false,
          error: "Route not found",
          path: req.originalUrl,
          method: req.method,
        });
      });

      // Global error handler
      app.use(errorHandler);

      console.log("✅ Routes loaded successfully");
    } catch (routeError) {
      console.error("❌ Route loading failed:", routeError.message);
      throw new Error(`Route loading failed: ${routeError.message}`);
    }

    // Step 5: Initialize Socket.IO
    console.log("🔌 Initializing Socket.IO...");
    try {
      const { initializeSocket } = require("./sockets/socketHandler");
      initializeSocket(server);
      console.log("✅ Socket.IO initialized successfully");
    } catch (socketError) {
      console.warn("⚠️  Socket.IO initialization error:", socketError.message);
    }

    // Step 6: Start the server
    const PORT = config.server.port;
    server.listen(PORT, () => {
      console.log("\n" + "=".repeat(70));
      console.log(`✅ SERVER RUNNING SUCCESSFULLY`);
      console.log("=".repeat(70));
      console.log(`🌍 Environment: ${config.server.env.toUpperCase()}`);
      console.log(`🚀 Server URL: http://localhost:${PORT}`);
      console.log(`📡 API Base URL: http://localhost:${PORT}/api`);
      console.log(`🔌 Socket.IO: ws://localhost:${PORT}${config.socket.path}`);
      console.log(`💾 Database: Connected`);
      console.log(`🔍 Health Check: http://localhost:${PORT}/health`);
      console.log("=".repeat(70) + "\n");

      if (config.server.isDevelopment) {
        console.log("📋 Available Routes:");
        console.log("   - POST   /api/auth/register");
        console.log("   - POST   /api/auth/login");
        console.log("   - POST   /api/complaints");
        console.log("   - GET    /api/complaints");
        console.log("   - GET    /api/complaints/:id");
        console.log("   - GET    /api/users/profile");
        console.log("   - GET    /api/departments");
        console.log("   - GET    /api/notifications");
        console.log("   - GET    /api/analytics/statistics");
        console.log("\n" + "=".repeat(70) + "\n");
      }

      logger.info(`Server started successfully on port ${PORT}`);
    });

    // Step 7: Set up cron jobs (if needed)
    if (config.server.isProduction) {
      try {
        setupCronJobs();
      } catch (cronError) {
        console.warn("⚠️  Cron jobs setup error:", cronError.message);
      }
    }
  } catch (error) {
    console.error("\n❌ SERVER STARTUP FAILED");
    console.error("=".repeat(70));
    console.error(`Error Name: ${error.name}`);
    console.error(`Error Message: ${error.message}`);
    console.error(`Stack Trace:`, error.stack);
    console.error("=".repeat(70) + "\n");

    logger.error(`Server startup failed: ${error.message}`);
    logger.error(error.stack);

    process.exit(1);
  }
};

/**
 * Set up cron jobs for scheduled tasks
 */
const setupCronJobs = () => {
  try {
    const cron = require("node-cron");
    const pushNotificationService = require("./services/pushNotificationService");
    const Complaint = require("./models/Complaint");
    const {
      emitSLAWarning,
      emitSLABreach,
    } = require("./sockets/socketHandler");

    // Check for SLA breaches every hour
    cron.schedule("0 * * * *", async () => {
      try {
        logger.info("🕐 Running scheduled SLA check...");

        const complaints = await Complaint.find({
          status: { $in: ["under_review", "assigned", "in_progress"] },
        }).populate("assignedTo");

        for (const complaint of complaints) {
          const timeRemaining =
            complaint.sla.expectedResolutionTime - new Date();
          const hoursRemaining = timeRemaining / (1000 * 60 * 60);

          // Warning: 4 hours before SLA breach
          if (hoursRemaining <= 4 && hoursRemaining > 0) {
            if (complaint.assignedTo) {
              await pushNotificationService.sendSLAWarning(complaint);
              emitSLAWarning(complaint.assignedTo.toString(), complaint);
            }
          }

          // Breach
          if (hoursRemaining <= 0 && !complaint.sla.isOverdue) {
            complaint.sla.isOverdue = true;
            complaint.sla.breachedAt = new Date();
            await complaint.save();

            if (complaint.assignedTo) {
              await pushNotificationService.sendSLABreach(complaint);
              emitSLABreach(complaint.assignedTo.toString(), complaint);
            }
          }
        }

        logger.info("✅ SLA check completed");
      } catch (error) {
        logger.error(`SLA check error: ${error.message}`);
      }
    });

    // Process scheduled notifications every 5 minutes
    cron.schedule("*/5 * * * *", async () => {
      try {
        logger.info("📬 Processing scheduled notifications...");
        await pushNotificationService.processScheduledNotifications();
        logger.info("✅ Scheduled notifications processed");
      } catch (error) {
        logger.error(
          `Scheduled notification processing error: ${error.message}`
        );
      }
    });

    // Clean up old notifications (daily at 2 AM)
    cron.schedule("0 2 * * *", async () => {
      try {
        logger.info("🧹 Cleaning up old notifications...");
        const Notification = require("./models/Notification");

        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        const result = await Notification.deleteMany({
          createdAt: { $lt: thirtyDaysAgo },
          isDeleted: true,
        });

        logger.info(`✅ Deleted ${result.deletedCount} old notifications`);
      } catch (error) {
        logger.error(`Notification cleanup error: ${error.message}`);
      }
    });

    logger.info("⏰ Cron jobs scheduled successfully");
  } catch (error) {
    logger.error(`Cron jobs setup error: ${error.message}`);
    throw error;
  }
};

// ==================== GRACEFUL SHUTDOWN ====================

/**
 * Handle graceful shutdown
 */
const gracefulShutdown = (signal) => {
  console.log(`\n${signal} received. Starting graceful shutdown...`);
  logger.info(`${signal} received. Starting graceful shutdown...`);

  server.close(async () => {
    console.log("🔌 HTTP server closed");
    logger.info("HTTP server closed");

    try {
      const { closeConnection } = require("./config/database");
      await closeConnection();
      console.log("💾 Database connection closed");
      logger.info("Database connection closed");
    } catch (error) {
      console.error("Error closing database connection:", error);
      logger.error(`Error closing database connection: ${error.message}`);
    }

    console.log("👋 Graceful shutdown complete");
    logger.info("Graceful shutdown complete");
    process.exit(0);
  });

  // Force shutdown after 30 seconds
  setTimeout(() => {
    console.error("⚠️  Forced shutdown after timeout");
    logger.error("Forced shutdown after timeout");
    process.exit(1);
  }, 30000);
};

// Listen for termination signals
process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

// ==================== START THE SERVER ====================

// Start server with error handling
startServer().catch((error) => {
  console.error("\n❌ FATAL ERROR DURING STARTUP");
  console.error(error);
  process.exit(1);
});

// Export for testing
module.exports = { app, server };
