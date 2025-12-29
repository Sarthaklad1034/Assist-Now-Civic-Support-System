// backend/src/config/websocket.js

const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const { config } = require("./env");
const logger = require("../utils/logger");
const User = require("../models/User");

let io;

/**
 * Initialize WebSocket Server
 * @param {Object} server - HTTP server instance
 * @returns {Object} - Socket.IO instance
 */
const initializeWebSocket = (server) => {
    io = new Server(server, {
        cors: {
            origin: [
                "http://localhost:3000", // React web portal
                "http://localhost:5173", // Vite dev server
                "http://localhost:8080", // Flutter web
                config.client.webUrl,
                config.client.mobileUrl,
            ],
            credentials: true,
            methods: ["GET", "POST"],
        },
        pingTimeout: 60000,
        pingInterval: 25000,
    });

    // Authentication middleware
    io.use(async(socket, next) => {
        try {
            const token =
                socket.handshake.auth.token || socket.handshake.headers.authorization;

            if (!token) {
                return next(new Error("Authentication token required"));
            }

            // Remove 'Bearer ' if present
            const cleanToken = token.replace("Bearer ", "");

            // Verify JWT token
            const decoded = jwt.verify(cleanToken, config.jwt.secret);

            // Get user from database
            const user = await User.findById(decoded.id).select(
                "fullName email role department isActive"
            );

            if (!user) {
                return next(new Error("User not found"));
            }

            if (!user.isActive) {
                return next(new Error("User account is inactive"));
            }

            // Attach user to socket
            socket.user = {
                id: user._id.toString(),
                email: user.email,
                fullName: user.fullName,
                role: user.role,
                department: user.department && user.department.toString(),
            };

            logger.info(`✅ WebSocket authenticated: ${user.email}`);
            next();
        } catch (error) {
            logger.error(`WebSocket auth error: ${error.message}`);
            next(new Error("Authentication failed"));
        }
    });

    // Connection handler
    io.on("connection", (socket) => {
        const userId = socket.user.id;

        logger.info(`🔌 User connected: ${socket.user.email} (${userId})`);

        // Join user-specific room
        socket.join(`user:${userId}`);

        // Join role-based room
        socket.join(`role:${socket.user.role}`);

        // Join department room if applicable
        if (socket.user.department) {
            socket.join(`department:${socket.user.department}`);
        }

        // Send connection confirmation
        socket.emit("connected", {
            message: "Connected to notification server",
            userId: userId,
            timestamp: new Date(),
        });

        // Handle notification acknowledgment
        socket.on("notification:ack", async(data) => {
            try {
                const { notificationId } = data;
                logger.info(`📬 Notification acknowledged: ${notificationId}`);

                // Update notification as delivered
                const Notification = require("../models/Notification");
                await Notification.findByIdAndUpdate(notificationId, {
                    $set: {
                        "deliveryStatus.push.delivered": true,
                        "deliveryStatus.push.deliveredAt": new Date(),
                        status: "delivered",
                    },
                });

                socket.emit("notification:ack:success", { notificationId });
            } catch (error) {
                logger.error(`Notification ack error: ${error.message}`);
            }
        });

        // Handle mark as read
        socket.on("notification:read", async(data) => {
            try {
                const { notificationId } = data;
                logger.info(`📖 Notification marked as read: ${notificationId}`);

                const Notification = require("../models/Notification");
                const notification = await Notification.findById(notificationId);

                if (notification && notification.recipient.toString() === userId) {
                    notification.markAsRead();
                    await notification.save();

                    socket.emit("notification:read:success", { notificationId });
                }
            } catch (error) {
                logger.error(`Mark as read error: ${error.message}`);
            }
        });

        // Handle typing indicators (for chat features)
        socket.on("typing:start", (data) => {
            socket.to(`complaint:${data.complaintId}`).emit("typing:start", {
                userId: userId,
                userName: socket.user.fullName,
            });
        });

        socket.on("typing:stop", (data) => {
            socket.to(`complaint:${data.complaintId}`).emit("typing:stop", {
                userId: userId,
            });
        });

        // Handle ping/pong for connection health
        socket.on("ping", () => {
            socket.emit("pong", { timestamp: new Date() });
        });

        // Handle disconnection
        socket.on("disconnect", (reason) => {
            logger.info(`🔌 User disconnected: ${socket.user.email} (${reason})`);
        });

        // Handle errors
        socket.on("error", (error) => {
            logger.error(`Socket error for ${socket.user.email}: ${error.message}`);
        });
    });

    logger.info("✅ WebSocket server initialized");
    return io;
};

/**
 * Get Socket.IO instance
 * @returns {Object} - Socket.IO instance
 */
const getIO = () => {
    if (!io) {
        throw new Error("WebSocket not initialized");
    }
    return io;
};

/**
 * Send notification to specific user
 * @param {String} userId - User ID
 * @param {Object} notification - Notification data
 */
const sendToUser = (userId, notification) => {
    if (!io) {
        logger.warn("WebSocket not initialized, skipping notification");
        return;
    }

    io.to(`user:${userId}`).emit("notification", notification);
    logger.info(`📤 Notification sent to user: ${userId}`);
};

/**
 * Send notification to multiple users
 * @param {Array} userIds - Array of user IDs
 * @param {Object} notification - Notification data
 */
const sendToMultipleUsers = (userIds, notification) => {
    if (!io) {
        logger.warn("WebSocket not initialized, skipping notifications");
        return;
    }

    userIds.forEach((userId) => {
        io.to(`user:${userId}`).emit("notification", notification);
    });

    logger.info(`📤 Notification sent to ${userIds.length} users`);
};

/**
 * Send notification to all users with specific role
 * @param {String} role - User role (citizen, department_staff, admin)
 * @param {Object} notification - Notification data
 */
const sendToRole = (role, notification) => {
    if (!io) {
        logger.warn("WebSocket not initialized, skipping notification");
        return;
    }

    io.to(`role:${role}`).emit("notification", notification);
    logger.info(`📤 Notification sent to role: ${role}`);
};

/**
 * Send notification to department
 * @param {String} departmentId - Department ID
 * @param {Object} notification - Notification data
 */
const sendToDepartment = (departmentId, notification) => {
    if (!io) {
        logger.warn("WebSocket not initialized, skipping notification");
        return;
    }

    io.to(`department:${departmentId}`).emit("notification", notification);
    logger.info(`📤 Notification sent to department: ${departmentId}`);
};

/**
 * Broadcast to all connected users
 * @param {Object} notification - Notification data
 */
const broadcast = (notification) => {
    if (!io) {
        logger.warn("WebSocket not initialized, skipping broadcast");
        return;
    }

    io.emit("notification", notification);
    logger.info(`📢 Broadcast notification sent to all users`);
};

/**
 * Check if user is online
 * @param {String} userId - User ID
 * @returns {Boolean} - Online status
 */
const isUserOnline = async(userId) => {
    if (!io) return false;

    const sockets = await io.in(`user:${userId}`).fetchSockets();
    return sockets.length > 0;
};

/**
 * Get online users count
 * @returns {Number} - Count of online users
 */
const getOnlineUsersCount = () => {
    if (!io) return 0;
    return io.sockets.sockets.size;
};

/**
 * Get user's socket connections
 * @param {String} userId - User ID
 * @returns {Array} - Array of socket instances
 */
const getUserSockets = async(userId) => {
    if (!io) return [];
    return await io.in(`user:${userId}`).fetchSockets();
};

module.exports = {
    initializeWebSocket,
    getIO,
    sendToUser,
    sendToMultipleUsers,
    sendToRole,
    sendToDepartment,
    broadcast,
    isUserOnline,
    getOnlineUsersCount,
    getUserSockets,
};