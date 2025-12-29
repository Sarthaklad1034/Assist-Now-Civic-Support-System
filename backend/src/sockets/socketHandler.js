// backend/src/sockets/socketHandler.js

const socketIO = require("socket.io");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Complaint = require("../models/Complaint");
const Notification = require("../models/Notification");
const { config } = require("../config/env");
const logger = require("../utils/logger");

/**
 * Socket.IO Handler
 * Manages real-time bidirectional communication between clients and server
 * Handles notifications, complaint updates, and real-time features
 */

let io;
const connectedUsers = new Map(); // userId -> Set of socketIds (supports multiple devices)
const socketUsers = new Map(); // socketId -> userId

/**
 * Initialize Socket.IO server
 * @param {Object} server - HTTP server instance
 * @returns {Object} - Socket.IO instance
 */
const initializeSocket = (server) => {
    io = socketIO(server, {
        cors: {
            origin: config.cors.origin,
            methods: ["GET", "POST"],
            credentials: true,
        },
        pingTimeout: config.socket.pingTimeout,
        pingInterval: config.socket.pingInterval,
        path: config.socket.path,
        transports: ["websocket", "polling"],
    });

    // Authentication middleware
    io.use(async(socket, next) => {
        try {
            const token =
                socket.handshake.auth.token ||
                (socket.handshake.headers.authorization &&
                    socket.handshake.headers.authorization.replace("Bearer ", ""));

            if (!token) {
                return next(new Error("Authentication error: Token required"));
            }

            const decoded = jwt.verify(token, config.jwt.secret);
            const user = await User.findById(decoded.id).select("-password");

            if (!user || !user.isActive) {
                return next(new Error("Authentication error: Invalid user"));
            }

            socket.userId = user._id.toString();
            socket.userRole = user.role;
            socket.userDepartment = user.department && user.department.toString();
            socket.userName = user.fullName;
            socket.userEmail = user.email;

            next();
        } catch (error) {
            logger.error(`Socket authentication error: ${error.message}`);
            next(new Error("Authentication error"));
        }
    });

    // Connection handler
    io.on("connection", (socket) => {
        handleConnection(socket);
    });

    logger.info("✅ Socket.IO initialized successfully");
    return io;
};

/**
 * Handle new socket connection
 * @param {Object} socket - Socket instance
 */
const handleConnection = (socket) => {
    const userId = socket.userId;

    // Store connection (support multiple devices per user)
    if (!connectedUsers.has(userId)) {
        connectedUsers.set(userId, new Set());
    }
    connectedUsers.get(userId).add(socket.id);
    socketUsers.set(socket.id, userId);

    logger.info(
        `🔌 User connected: ${socket.userName} (${userId}) - Socket: ${socket.id}`
    );

    // Join user-specific room
    socket.join(`user:${userId}`);

    // Join role-specific room
    socket.join(`role:${socket.userRole}`);

    // Join department room if applicable
    if (socket.userDepartment) {
        socket.join(`department:${socket.userDepartment}`);
    }

    // Send connection confirmation
    socket.emit("connected", {
        userId,
        socketId: socket.id,
        userName: socket.userName,
        role: socket.userRole,
        timestamp: new Date(),
        serverTime: Date.now(),
    });

    // Send pending notifications immediately after connection
    sendPendingNotifications(socket, userId);

    // Broadcast online status to relevant users
    broadcastUserStatus(userId, "online");

    // ============================================
    // NOTIFICATION EVENT HANDLERS
    // ============================================

    /**
     * Get pending notifications
     */
    socket.on("get:pending", async() => {
        try {
            await sendPendingNotifications(socket, userId);
        } catch (error) {
            logger.error(`Get pending notifications error: ${error.message}`);
            socket.emit("error", { message: "Failed to get pending notifications" });
        }
    });

    /**
     * Acknowledge notification receipt
     */
    socket.on("notification:ack", async(data) => {
        try {
            const { notificationId } = data;

            if (!notificationId) {
                return socket.emit("error", { message: "notificationId required" });
            }

            logger.info(`📬 Notification acknowledged: ${notificationId}`);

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
            socket.emit("notification:ack:error", {
                error: error.message,
                notificationId: data.notificationId,
            });
        }
    });

    /**
     * Mark notification as read
     */
    socket.on("notification:read", async(data) => {
        try {
            const { notificationId } = data;

            if (!notificationId) {
                return socket.emit("error", { message: "notificationId required" });
            }

            logger.info(`📖 Notification marked as read: ${notificationId}`);

            const notification = await Notification.findById(notificationId);

            if (!notification) {
                return socket.emit("notification:read:error", {
                    error: "Notification not found",
                });
            }

            if (notification.recipient.toString() !== userId) {
                return socket.emit("notification:read:error", {
                    error: "Access denied",
                });
            }

            notification.markAsRead();
            await notification.save();

            socket.emit("notification:read:success", { notificationId });

            // Sync with user's other devices
            socket.to(`user:${userId}`).emit("notification:read:sync", {
                notificationId,
            });
        } catch (error) {
            logger.error(`Mark as read error: ${error.message}`);
            socket.emit("notification:read:error", { error: error.message });
        }
    });

    /**
     * Mark all notifications as read
     */
    socket.on("notification:markAllRead", async(data) => {
        try {
            const { category } = data || {};

            const query = {
                recipient: userId,
                isRead: false,
                isDeleted: false,
            };

            if (category) {
                query.category = category;
            }

            const result = await Notification.updateMany(query, {
                $set: {
                    isRead: true,
                    readAt: new Date(),
                    status: "read",
                },
            });

            logger.info(
                `📖 Marked ${result.modifiedCount} notifications as read for ${userId}`
            );

            socket.emit("notification:markAllRead:success", {
                count: result.modifiedCount,
            });

            // Sync with other devices
            socket.to(`user:${userId}`).emit("notification:markAllRead:sync", {
                category,
            });
        } catch (error) {
            logger.error(`Mark all as read error: ${error.message}`);
            socket.emit("notification:markAllRead:error", { error: error.message });
        }
    });

    /**
     * Get unread notification count
     */
    socket.on("notification:getUnreadCount", async() => {
        try {
            const unreadCount = await Notification.countDocuments({
                recipient: userId,
                isRead: false,
                isDeleted: false,
                isExpired: false,
            });

            socket.emit("notification:unreadCount", { count: unreadCount });
        } catch (error) {
            logger.error(`Get unread count error: ${error.message}`);
            socket.emit("error", { message: "Failed to get unread count" });
        }
    });

    // ============================================
    // COMPLAINT EVENT HANDLERS
    // ============================================

    /**
     * Subscribe to complaint updates
     */
    socket.on("complaint:subscribe", async(data) => {
        await handleComplaintSubscribe(socket, data.complaintId || data);
    });

    /**
     * Unsubscribe from complaint updates
     */
    socket.on("complaint:unsubscribe", (data) => {
        handleComplaintUnsubscribe(socket, data.complaintId || data);
    });

    /**
     * Typing indicator for complaint comments
     */
    socket.on("complaint:typing", (data) => {
        handleComplaintTyping(socket, data);
    });

    /**
     * Track complaint view
     */
    socket.on("complaint:view", (data) => {
        handleComplaintView(socket, data.complaintId || data);
    });

    /**
     * Request complaint status
     */
    socket.on("status:request", (data) => {
        handleStatusRequest(socket, data.complaintId || data);
    });

    // ============================================
    // DASHBOARD EVENT HANDLERS (Admin/Staff)
    // ============================================

    /**
     * Subscribe to live dashboard updates
     */
    socket.on("dashboard:subscribe", () => {
        handleDashboardSubscribe(socket);
    });

    /**
     * Unsubscribe from dashboard updates
     */
    socket.on("dashboard:unsubscribe", () => {
        handleDashboardUnsubscribe(socket);
    });

    // ============================================
    // TYPING INDICATORS (Generic)
    // ============================================

    socket.on("typing:start", (data) => {
        const { complaintId, roomId } = data;
        const targetRoom = complaintId ?
            `complaint:${complaintId}` :
            roomId || null;

        if (targetRoom) {
            socket.to(targetRoom).emit("typing:start", {
                userId: socket.userId,
                userName: socket.userName,
                timestamp: new Date(),
            });
        }
    });

    socket.on("typing:stop", (data) => {
        const { complaintId, roomId } = data;
        const targetRoom = complaintId ?
            `complaint:${complaintId}` :
            roomId || null;

        if (targetRoom) {
            socket.to(targetRoom).emit("typing:stop", {
                userId: socket.userId,
                timestamp: new Date(),
            });
        }
    });

    // ============================================
    // LOCATION TRACKING (Field Staff)
    // ============================================

    socket.on("location:update", (data) => {
        handleLocationUpdate(socket, data);
    });

    // ============================================
    // CONNECTION HEALTH
    // ============================================

    /**
     * Ping/Pong for connection health check
     */
    socket.on("ping", () => {
        socket.emit("pong", {
            timestamp: new Date(),
            serverTime: Date.now(),
        });
    });

    // ============================================
    // DISCONNECTION HANDLER
    // ============================================

    socket.on("disconnect", (reason) => {
        handleDisconnection(socket, reason);
    });

    // ============================================
    // ERROR HANDLER
    // ============================================

    socket.on("error", (error) => {
        logger.error(`Socket error for user ${userId}: ${error.message}`);
    });
};

// ============================================
// HELPER FUNCTIONS
// ============================================

/**
 * Send pending notifications to user
 */
const sendPendingNotifications = async(socket, userId) => {
    try {
        const pendingNotifications = await Notification.find({
                recipient: userId,
                status: "pending",
                isDeleted: false,
                isExpired: false,
            })
            .sort({ createdAt: -1 })
            .limit(50)
            .populate("data.complaintId", "complaintId title status")
            .populate("data.departmentId", "name code");

        if (pendingNotifications.length > 0) {
            for (const notification of pendingNotifications) {
                socket.emit("notification:new", {
                    notification: notification.toDisplayObject(),
                    timestamp: new Date(),
                });

                // Mark as sent and delivered
                notification.markAsSent("push");
                notification.markAsDelivered("push");
                await notification.save();
            }

            logger.info(
                `📬 Sent ${pendingNotifications.length} pending notifications to ${userId}`
            );
        }
    } catch (error) {
        logger.error(`Send pending notifications error: ${error.message}`);
    }
};

/**
 * Handle complaint subscription
 */
const handleComplaintSubscribe = async(socket, complaintId) => {
    try {
        if (!complaintId) {
            return socket.emit("error", { message: "complaintId required" });
        }

        const complaint = await Complaint.findById(complaintId);

        if (!complaint) {
            return socket.emit("error", { message: "Complaint not found" });
        }

        // Check access permission
        const hasAccess =
            socket.userRole === "admin" ||
            (complaint.citizen && complaint.citizen.toString() === socket.userId) ||
            (complaint.assignedTo &&
                complaint.assignedTo.toString() === socket.userId) ||
            (complaint.department &&
                complaint.department.toString() === socket.userDepartment);

        if (!hasAccess) {
            return socket.emit("error", { message: "Access denied" });
        }

        socket.join(`complaint:${complaintId}`);
        logger.info(`User ${socket.userId} subscribed to complaint ${complaintId}`);

        socket.emit("complaint:subscribed", { complaintId });
    } catch (error) {
        logger.error(`Complaint subscribe error: ${error.message}`);
        socket.emit("error", { message: "Failed to subscribe to complaint" });
    }
};

/**
 * Handle complaint unsubscription
 */
const handleComplaintUnsubscribe = (socket, complaintId) => {
    if (!complaintId) return;

    socket.leave(`complaint:${complaintId}`);
    logger.info(
        `User ${socket.userId} unsubscribed from complaint ${complaintId}`
    );
    socket.emit("complaint:unsubscribed", { complaintId });
};

/**
 * Handle complaint typing indicator
 */
const handleComplaintTyping = (socket, data) => {
    const { complaintId, isTyping } = data;

    if (!complaintId) return;

    socket.to(`complaint:${complaintId}`).emit("complaint:typing", {
        userId: socket.userId,
        userName: socket.userName,
        isTyping,
        timestamp: new Date(),
    });
};

/**
 * Handle complaint view tracking
 */
const handleComplaintView = async(socket, complaintId) => {
    try {
        if (!complaintId) return;

        socket.to(`complaint:${complaintId}`).emit("complaint:viewer", {
            userId: socket.userId,
            userName: socket.userName,
            timestamp: new Date(),
        });
    } catch (error) {
        logger.error(`Complaint view error: ${error.message}`);
    }
};

/**
 * Handle location update (for field staff)
 */
const handleLocationUpdate = (socket, data) => {
    const { latitude, longitude, accuracy } = data;

    if (!latitude || !longitude) return;

    logger.info(
        `Location update from ${socket.userId}: ${latitude}, ${longitude}`
    );

    // Broadcast to admin/department
    if (socket.userDepartment) {
        socket.to(`department:${socket.userDepartment}`).emit("staff:location", {
            userId: socket.userId,
            userName: socket.userName,
            latitude,
            longitude,
            accuracy,
            timestamp: new Date(),
        });
    }
};

/**
 * Handle status request
 */
const handleStatusRequest = async(socket, complaintId) => {
    try {
        if (!complaintId) return;

        const complaint = await Complaint.findById(complaintId).select(
            "status timeline"
        );

        if (complaint) {
            socket.emit("status:response", {
                complaintId,
                status: complaint.status,
                latestUpdate: complaint.timeline && complaint.timeline.length > 0 ?
                    complaint.timeline[complaint.timeline.length - 1] :
                    null,
                timestamp: new Date(),
            });
        }
    } catch (error) {
        logger.error(`Status request error: ${error.message}`);
    }
};

/**
 * Handle dashboard subscription (admin/staff only)
 */
const handleDashboardSubscribe = (socket) => {
    if (socket.userRole === "admin" || socket.userRole === "department_staff") {
        socket.join("dashboard:live");
        logger.info(`User ${socket.userId} subscribed to live dashboard`);
        socket.emit("dashboard:subscribed");
    } else {
        socket.emit("error", { message: "Access denied to dashboard" });
    }
};

/**
 * Handle dashboard unsubscription
 */
const handleDashboardUnsubscribe = (socket) => {
    socket.leave("dashboard:live");
    socket.emit("dashboard:unsubscribed");
};

/**
 * Handle disconnection
 */
const handleDisconnection = (socket, reason) => {
    const userId = socket.userId;

    // Remove socket from user's connections
    if (connectedUsers.has(userId)) {
        connectedUsers.get(userId).delete(socket.id);

        // Remove user entry if no more connections
        if (connectedUsers.get(userId).size === 0) {
            connectedUsers.delete(userId);
            // Broadcast offline status only when all devices disconnect
            broadcastUserStatus(userId, "offline");
        }
    }

    socketUsers.delete(socket.id);

    logger.info(
        `🔌 User disconnected: ${socket.userName} (${userId}) - Reason: ${reason}`
    );
};

/**
 * Broadcast user online/offline status
 */
const broadcastUserStatus = (userId, status) => {
    if (!io) return;

    io.emit("user:status", {
        userId,
        status,
        timestamp: new Date(),
    });
};

// ============================================
// EMIT FUNCTIONS - Complaint Related
// ============================================

/**
 * Emit complaint status update to relevant users
 */
const emitComplaintStatusUpdate = (complaintId, statusData) => {
    if (!io) return;

    io.to(`complaint:${complaintId}`).emit("complaint:status_updated", {
        complaintId,
        ...statusData,
        timestamp: new Date(),
    });

    logger.info(`Emitted status update for complaint ${complaintId}`);
};

/**
 * Emit new complaint notification to department
 */
const emitNewComplaintToDepartment = (departmentId, complaintData) => {
    if (!io) return;

    io.to(`department:${departmentId}`).emit("complaint:new", {
        complaint: complaintData,
        timestamp: new Date(),
    });

    // Also notify admins
    io.to("role:admin").emit("complaint:new", {
        complaint: complaintData,
        timestamp: new Date(),
    });

    logger.info(`Emitted new complaint to department ${departmentId}`);
};

/**
 * Emit complaint assignment notification
 */
const emitComplaintAssignment = (userId, complaintData) => {
    if (!io) return;

    io.to(`user:${userId}`).emit("complaint:assigned", {
        complaint: complaintData,
        timestamp: new Date(),
    });

    logger.info(`Emitted complaint assignment to user ${userId}`);
};

/**
 * Emit SLA warning
 */
const emitSLAWarning = (userId, complaintData) => {
    if (!io) return;

    io.to(`user:${userId}`).emit("complaint:sla_warning", {
        complaint: complaintData,
        timestamp: new Date(),
    });

    logger.info(`Emitted SLA warning to user ${userId}`);
};

/**
 * Emit SLA breach
 */
const emitSLABreach = (userId, complaintData) => {
    if (!io) return;

    io.to(`user:${userId}`).emit("complaint:sla_breach", {
        complaint: complaintData,
        timestamp: new Date(),
    });

    logger.info(`Emitted SLA breach to user ${userId}`);
};

// ============================================
// EMIT FUNCTIONS - Notification Related
// ============================================

/**
 * Emit notification to specific user
 */
const emitNotificationToUser = (userId, notification) => {
    if (!io) return;

    io.to(`user:${userId}`).emit("notification:new", {
        notification,
        timestamp: new Date(),
    });

    logger.info(`📤 Emitted notification to user ${userId}`);
};

/**
 * Emit notification to multiple users
 */
const emitNotificationToUsers = (userIds, notification) => {
    if (!io) return;

    userIds.forEach((userId) => {
        io.to(`user:${userId}`).emit("notification:new", {
            notification,
            timestamp: new Date(),
        });
    });

    logger.info(`📤 Emitted notification to ${userIds.length} users`);
};

/**
 * Emit notification to department
 */
const emitNotificationToDepartment = (departmentId, notification) => {
    if (!io) return;

    io.to(`department:${departmentId}`).emit("notification:new", {
        notification,
        timestamp: new Date(),
    });

    logger.info(`📤 Emitted notification to department ${departmentId}`);
};

// ============================================
// EMIT FUNCTIONS - Generic (for WebSocket Service)
// ============================================

/**
 * Emit to specific user (generic event)
 */
const emitToUser = (userId, event, data) => {
    if (!io) {
        logger.warn("Socket.IO not initialized");
        return false;
    }

    io.to(`user:${userId}`).emit(event, {
        ...data,
        timestamp: new Date(),
    });

    logger.info(`📤 Emitted '${event}' to user: ${userId}`);
    return true;
};

/**
 * Emit to multiple users
 */
const emitToMultipleUsers = (userIds, event, data) => {
    if (!io) return false;

    userIds.forEach((userId) => {
        io.to(`user:${userId}`).emit(event, {
            ...data,
            timestamp: new Date(),
        });
    });

    logger.info(`📤 Emitted '${event}' to ${userIds.length} users`);
    return true;
};

/**
 * Emit to role
 */
const emitToRole = (role, event, data) => {
    if (!io) return false;

    io.to(`role:${role}`).emit(event, {
        ...data,
        timestamp: new Date(),
    });

    logger.info(`📤 Emitted '${event}' to role: ${role}`);
    return true;
};

/**
 * Emit to department
 */
const emitToDepartment = (departmentId, event, data) => {
    if (!io) return false;

    io.to(`department:${departmentId}`).emit(event, {
        ...data,
        timestamp: new Date(),
    });

    logger.info(`📤 Emitted '${event}' to department: ${departmentId}`);
    return true;
};

/**
 * Broadcast to all connected users
 */
const broadcast = (event, data) => {
    if (!io) return false;

    io.emit(event, {
        ...data,
        timestamp: new Date(),
    });

    logger.info(`📢 Broadcasted '${event}' to all users`);
    return true;
};

// ============================================
// EMIT FUNCTIONS - Dashboard & System
// ============================================

/**
 * Emit dashboard update (live statistics)
 */
const emitDashboardUpdate = (data) => {
    if (!io) return;

    io.to("dashboard:live").emit("dashboard:update", {
        ...data,
        timestamp: new Date(),
    });
};

/**
 * Broadcast system announcement
 */
const broadcastSystemAnnouncement = (announcement) => {
    if (!io) return;

    io.emit("system:announcement", {
        announcement,
        timestamp: new Date(),
    });

    logger.info("📢 Broadcasted system announcement");
};

// ============================================
// UTILITY FUNCTIONS
// ============================================

/**
 * Get online users count
 */
const getOnlineUsersCount = () => {
    return connectedUsers.size;
};

/**
 * Get connected user IDs
 */
const getConnectedUsers = () => {
    return Array.from(connectedUsers.keys());
};

/**
 * Get online user IDs (alias for getConnectedUsers)
 */
const getOnlineUserIds = () => {
    return Array.from(connectedUsers.keys());
};

/**
 * Check if user is online
 */
const isUserOnline = (userId) => {
    return connectedUsers.has(userId) && connectedUsers.get(userId).size > 0;
};

/**
 * Get socket.io instance
 */
const getIO = () => {
    if (!io) {
        throw new Error("Socket.IO not initialized");
    }
    return io;
};

/**
 * Get user's socket IDs (for debugging)
 */
const getUserSockets = (userId) => {
    if (!connectedUsers.has(userId)) {
        return [];
    }
    return Array.from(connectedUsers.get(userId));
};

// ============================================
// MODULE EXPORTS
// ============================================

module.exports = {
    // Initialization
    initializeSocket,
    getIO,

    // Complaint-specific emitters
    emitComplaintStatusUpdate,
    emitNewComplaintToDepartment,
    emitComplaintAssignment,
    emitSLAWarning,
    emitSLABreach,

    // Notification-specific emitters
    emitNotificationToUser,
    emitNotificationToUsers,
    emitNotificationToDepartment,

    // Generic emitters (for WebSocket service)
    emitToUser,
    emitToMultipleUsers,
    emitToRole,
    emitToDepartment,
    broadcast,

    // Dashboard & System
    emitDashboardUpdate,
    broadcastSystemAnnouncement,

    // Utility functions
    getOnlineUsersCount,
    getConnectedUsers,
    getOnlineUserIds,
    isUserOnline,
    getUserSockets,
};