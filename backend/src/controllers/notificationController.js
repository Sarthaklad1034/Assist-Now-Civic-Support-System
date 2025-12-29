// backend/src/controllers/notificationController.js

const Notification = require("../models/Notification");
const User = require("../models/User");
const webSocketNotificationService = require("../services/webSocketNotificationService");
const emailService = require("../services/emailService");
const logger = require("../utils/logger");
const { successResponse, errorResponse } = require("../utils/responseHandler");

/**
 * Get user's notifications (with filters and pagination)
 */
exports.getUserNotifications = async(req, res) => {
    try {
        const {
            category,
            type,
            isRead,
            page = 1,
            limit = 20,
            sortBy = "createdAt",
            order = "desc",
        } = req.query;

        const userId = req.user.id;

        // Build query
        const query = {
            recipient: userId,
            isDeleted: false,
        };

        if (category) query.category = category;
        if (type) query.type = type;
        if (typeof isRead !== "undefined") query.isRead = isRead === "true";

        // Pagination
        const skip = (parseInt(page) - 1) * parseInt(limit);
        const sortOrder = order === "asc" ? 1 : -1;

        // Execute query
        const notifications = await Notification.find(query)
            .populate("data.complaintId", "complaintId title status")
            .populate("data.departmentId", "name code")
            .sort({
                [sortBy]: sortOrder,
            })
            .limit(parseInt(limit))
            .skip(skip);

        // Get total count
        const total = await Notification.countDocuments(query);

        // Get unread count
        const unreadCount = await Notification.getUnreadCount(userId);

        return successResponse(res, {
            notifications: notifications.map((n) => n.toDisplayObject()),
            unreadCount,
            pagination: {
                total,
                page: parseInt(page),
                limit: parseInt(limit),
                pages: Math.ceil(total / parseInt(limit)),
            },
        });
    } catch (error) {
        logger.error(`Get notifications error: ${error.message}`);
        return errorResponse(res, error.message, 500);
    }
};

/**
 * Get unread notifications
 */
exports.getUnreadNotifications = async(req, res) => {
    try {
        const { limit = 20, skip = 0 } = req.query;

        const notifications = await Notification.getUnreadNotifications(
            req.user.id, {
                limit: parseInt(limit),
                skip: parseInt(skip),
            }
        );

        const unreadCount = await Notification.getUnreadCount(req.user.id);

        return successResponse(res, {
            notifications: notifications.map((n) => n.toDisplayObject()),
            unreadCount,
        });
    } catch (error) {
        logger.error(`Get unread notifications error: ${error.message}`);
        return errorResponse(res, error.message, 500);
    }
};

/**
 * Get unread notification count
 */
exports.getUnreadCount = async(req, res) => {
    try {
        const unreadCount = await Notification.getUnreadCount(req.user.id);
        return successResponse(res, { unreadCount });
    } catch (error) {
        logger.error(`Get unread count error: ${error.message}`);
        return errorResponse(res, error.message, 500);
    }
};

/**
 * Get notification by ID
 */
exports.getNotificationById = async(req, res) => {
    try {
        const { id } = req.params;

        const notification = await Notification.findById(id)
            .populate("data.complaintId", "complaintId title status category")
            .populate("data.departmentId", "name code");

        if (!notification) {
            return errorResponse(res, "Notification not found", 404);
        }

        if (notification.recipient.toString() !== req.user.id) {
            return errorResponse(res, "Access denied", 403);
        }

        return successResponse(res, {
            notification: notification.toDisplayObject(),
        });
    } catch (error) {
        logger.error(`Get notification error: ${error.message}`);
        return errorResponse(res, error.message, 500);
    }
};

/**
 * Mark notification as read
 */
exports.markAsRead = async(req, res) => {
    try {
        const { id } = req.params;

        const notification = await Notification.findById(id);

        if (!notification) {
            return errorResponse(res, "Notification not found", 404);
        }

        if (notification.recipient.toString() !== req.user.id) {
            return errorResponse(res, "Access denied", 403);
        }

        notification.markAsRead();
        await notification.save();

        logger.info(`📖 Notification marked as read: ${id}`);

        return successResponse(
            res, { notification: notification.toDisplayObject() },
            "Notification marked as read"
        );
    } catch (error) {
        logger.error(`Mark as read error: ${error.message}`);
        return errorResponse(res, error.message, 500);
    }
};

/**
 * Mark all notifications as read
 */
exports.markAllAsRead = async(req, res) => {
    try {
        const { category } = req.query;

        const result = await Notification.markAllAsRead(req.user.id, category);

        logger.info(
            `📖 Marked ${result.modifiedCount} notifications as read for user: ${req.user.id}`
        );

        return successResponse(
            res, { markedCount: result.modifiedCount },
            "All notifications marked as read"
        );
    } catch (error) {
        logger.error(`Mark all as read error: ${error.message}`);
        return errorResponse(res, error.message, 500);
    }
};

/**
 * Delete notification (soft delete)
 */
exports.deleteNotification = async(req, res) => {
    try {
        const { id } = req.params;

        const notification = await Notification.findById(id);

        if (!notification) {
            return errorResponse(res, "Notification not found", 404);
        }

        if (notification.recipient.toString() !== req.user.id) {
            return errorResponse(res, "Access denied", 403);
        }

        notification.softDelete();
        await notification.save();

        logger.info(`🗑️ Notification deleted: ${id}`);

        return successResponse(res, null, "Notification deleted successfully");
    } catch (error) {
        logger.error(`Delete notification error: ${error.message}`);
        return errorResponse(res, error.message, 500);
    }
};

/**
 * Delete multiple notifications (soft delete)
 */
exports.deleteMultipleNotifications = async(req, res) => {
    try {
        const { notificationIds } = req.body;

        if (!notificationIds || !Array.isArray(notificationIds)) {
            return errorResponse(res, "notificationIds array is required", 400);
        }

        const result = await Notification.updateMany({
            _id: { $in: notificationIds },
            recipient: req.user.id,
        }, {
            $set: {
                isDeleted: true,
                deletedAt: new Date(),
            },
        });

        logger.info(
            `🗑️ Deleted ${result.modifiedCount} notifications for user: ${req.user.id}`
        );

        return successResponse(
            res, { deletedCount: result.modifiedCount },
            "Notifications deleted successfully"
        );
    } catch (error) {
        logger.error(`Delete multiple notifications error: ${error.message}`);
        return errorResponse(res, error.message, 500);
    }
};

/**
 * Clear all notifications (soft delete all)
 */
exports.clearAllNotifications = async(req, res) => {
    try {
        const result = await Notification.updateMany({
            recipient: req.user.id,
            isDeleted: false,
        }, {
            $set: {
                isDeleted: true,
                deletedAt: new Date(),
            },
        });

        logger.info(
            `🗑️ Cleared ${result.modifiedCount} notifications for user: ${req.user.id}`
        );

        return successResponse(
            res, { clearedCount: result.modifiedCount },
            "All notifications cleared"
        );
    } catch (error) {
        logger.error(`Clear all notifications error: ${error.message}`);
        return errorResponse(res, error.message, 500);
    }
};

/**
 * Get notifications by category
 */
exports.getNotificationsByCategory = async(req, res) => {
    try {
        const { category } = req.params;
        const { limit = 20, skip = 0 } = req.query;

        const notifications = await Notification.getByCategory(
            req.user.id,
            category, {
                limit: parseInt(limit),
                skip: parseInt(skip),
            }
        );

        return successResponse(res, {
            notifications: notifications.map((n) => n.toDisplayObject()),
            category,
            count: notifications.length,
        });
    } catch (error) {
        logger.error(`Get notifications by category error: ${error.message}`);
        return errorResponse(res, error.message, 500);
    }
};

/**
 * Send notification to user(s) - Admin/Staff only
 */
exports.sendNotification = async(req, res) => {
    try {
        const {
            recipientIds,
            type,
            category,
            priority,
            title,
            body,
            data,
            channels,
            scheduledFor,
        } = req.body;

        if (!recipientIds ||
            !Array.isArray(recipientIds) ||
            recipientIds.length === 0
        ) {
            return errorResponse(res, "recipientIds array is required", 400);
        }

        if (!title || !body) {
            return errorResponse(res, "Title and body are required", 400);
        }

        const notificationData = {
            type: type || "general",
            category: category || "system",
            priority: priority || "medium",
            title,
            body,
            data: data || {},
            channels: channels || ["push", "in_app"],
        };

        // If scheduled, create notification records for future delivery
        if (scheduledFor) {
            const notifications = recipientIds.map((recipientId) => ({
                recipient: recipientId,
                ...notificationData,
                scheduledFor: new Date(scheduledFor),
                isScheduled: true,
                status: "pending",
            }));

            await Notification.createBulk(notifications);

            logger.info(`📅 Scheduled ${notifications.length} notifications`);

            return successResponse(
                res, { scheduledCount: notifications.length },
                "Notifications scheduled successfully"
            );
        }

        // Send immediately via WebSocket
        const result = await webSocketNotificationService.sendToMultipleUsers(
            recipientIds,
            notificationData
        );

        logger.info(
            `📤 Notifications sent: ${result.sent} delivered, ${result.stored} stored`
        );

        return successResponse(
            res, {
                sent: result.sent,
                stored: result.stored,
                batchId: result.batchId,
            },
            "Notifications sent successfully"
        );
    } catch (error) {
        logger.error(`Send notification error: ${error.message}`);
        return errorResponse(res, error.message, 500);
    }
};

/**
 * Broadcast notification to all users - Admin only
 */
exports.broadcastNotification = async(req, res) => {
    try {
        const { type, category, priority, title, body, data, channels, userRole } =
        req.body;

        if (!title || !body) {
            return errorResponse(res, "Title and body are required", 400);
        }

        const notificationData = {
            type: type || "system_update",
            category: category || "announcement",
            priority: priority || "medium",
            title,
            body,
            data: data || {},
            channels: channels || ["push", "in_app"],
        };

        let result;

        if (userRole) {
            result = await webSocketNotificationService.sendToRole(
                userRole,
                notificationData
            );
        } else {
            result = await webSocketNotificationService.broadcastToAll(
                notificationData
            );
        }

        logger.info(
            `📢 Broadcast notification sent to ${result.recipientCount} users`
        );

        return successResponse(
            res, { recipientCount: result.recipientCount, batchId: result.batchId },
            "Broadcast notification sent successfully"
        );
    } catch (error) {
        logger.error(`Broadcast notification error: ${error.message}`);
        return errorResponse(res, error.message, 500);
    }
};

/**
 * Send test notification - ANY AUTHENTICATED USER
 */
exports.sendTestNotification = async(req, res) => {
    try {
        const notificationData = {
            type: "system_update",
            category: "system",
            priority: "low",
            title: "Test Notification",
            body: "This is a test notification from Assist Now system via WebSocket.",
            data: {
                testMode: true,
            },
            channels: ["push", "in_app"],
        };

        await webSocketNotificationService.sendToUser(
            req.user.id,
            notificationData
        );

        logger.info(`🧪 Test notification sent to user: ${req.user.id}`);

        return successResponse(res, null, "Test notification sent successfully");
    } catch (error) {
        logger.error(`Test notification error: ${error.message}`);
        return errorResponse(res, error.message, 500);
    }
};

/**
 * Get pending notifications
 */
exports.getPendingNotifications = async(req, res) => {
    try {
        const result = await webSocketNotificationService.sendPendingNotifications(
            req.user.id
        );

        return successResponse(
            res, { count: result.count },
            "Pending notifications retrieved"
        );
    } catch (error) {
        logger.error(`Get pending notifications error: ${error.message}`);
        return errorResponse(res, error.message, 500);
    }
};

/**
 * Get notification statistics
 */
exports.getUserNotificationStats = async(req, res) => {
    try {
        const { startDate, endDate } = req.query;

        const start = startDate ?
            new Date(startDate) :
            new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        const end = endDate ? new Date(endDate) : new Date();

        const stats = await Notification.getUserStats(req.user.id, start, end);

        if (!stats) {
            return successResponse(res, {
                statistics: {
                    total: 0,
                    read: 0,
                    clicked: 0,
                    byCategory: [],
                    byType: [],
                },
            });
        }

        const categoryStats = {};
        stats.byCategory.forEach((item) => {
            categoryStats[item.category] = (categoryStats[item.category] || 0) + 1;
        });

        const typeStats = {};
        stats.byType.forEach((item) => {
            typeStats[item.type] = (typeStats[item.type] || 0) + 1;
        });

        return successResponse(res, {
            statistics: {
                total: stats.total,
                read: stats.read,
                clicked: stats.clicked,
                readRate: ((stats.read / stats.total) * 100).toFixed(2),
                clickRate: ((stats.clicked / stats.total) * 100).toFixed(2),
                byCategory: categoryStats,
                byType: typeStats,
            },
            period: { startDate: start, endDate: end },
        });
    } catch (error) {
        logger.error(`Get notification stats error: ${error.message}`);
        return errorResponse(res, error.message, 500);
    }
};

/**
 * Track notification click
 */
exports.trackNotificationClick = async(req, res) => {
    try {
        const { id } = req.params;

        const notification = await Notification.findById(id);

        if (!notification) {
            return errorResponse(res, "Notification not found", 404);
        }

        if (notification.recipient.toString() !== req.user.id) {
            return errorResponse(res, "Access denied", 403);
        }

        notification.markAsClicked();

        if (!notification.isRead) {
            notification.markAsRead();
        }

        await notification.save();

        logger.info(`👆 Notification clicked: ${id}`);

        return successResponse(res, null, "Click tracked successfully");
    } catch (error) {
        logger.error(`Track click error: ${error.message}`);
        return errorResponse(res, error.message, 500);
    }
};

/**
 * Get notifications by batch ID - Admin only
 */
exports.getNotificationsByBatch = async(req, res) => {
    try {
        const { batchId } = req.params;

        const notifications = await Notification.getByBatch(batchId);

        const stats = {
            total: notifications.length,
            sent: notifications.filter((n) => n.status !== "pending").length,
            delivered: notifications.filter((n) => n.status === "delivered").length,
            read: notifications.filter((n) => n.isRead).length,
            failed: notifications.filter((n) => n.status === "failed").length,
        };

        return successResponse(res, {
            notifications: notifications.map((n) => ({
                id: n._id,
                recipient: n.recipient,
                status: n.status,
                isRead: n.isRead,
                createdAt: n.createdAt,
            })),
            statistics: stats,
            batchId,
        });
    } catch (error) {
        logger.error(`Get batch notifications error: ${error.message}`);
        return errorResponse(res, error.message, 500);
    }
};

/**
 * Get notification preferences
 */
exports.getNotificationPreferences = async(req, res) => {
    try {
        const user = await User.findById(req.user.id).select(
            "notificationPreferences"
        );

        if (!user) {
            return errorResponse(res, "User not found", 404);
        }

        return successResponse(res, {
            preferences: user.notificationPreferences,
        });
    } catch (error) {
        logger.error(`Get notification preferences error: ${error.message}`);
        return errorResponse(res, error.message, 500);
    }
};

/**
 * Update notification preferences
 */
exports.updateNotificationPreferences = async(req, res) => {
    try {
        const {
            push,
            email,
            sms,
            complaintUpdates,
            feedbackRequests,
            nearbyComplaints,
            departmentAnnouncements,
            systemNotifications,
        } = req.body;

        const user = await User.findById(req.user.id);

        if (!user) {
            return errorResponse(res, "User not found", 404);
        }

        // Update main channel preferences
        if (typeof push !== "undefined") {
            user.notificationPreferences.push = push;
        }
        if (typeof email !== "undefined") {
            user.notificationPreferences.email = email;
        }
        if (typeof sms !== "undefined") {
            user.notificationPreferences.sms = sms;
        }

        // Update specific notification type preferences
        if (typeof complaintUpdates !== "undefined") {
            user.notificationPreferences.complaintUpdates = complaintUpdates;
        }
        if (typeof feedbackRequests !== "undefined") {
            user.notificationPreferences.feedbackRequests = feedbackRequests;
        }
        if (typeof nearbyComplaints !== "undefined") {
            user.notificationPreferences.nearbyComplaints = nearbyComplaints;
        }
        if (typeof departmentAnnouncements !== "undefined") {
            user.notificationPreferences.departmentAnnouncements =
                departmentAnnouncements;
        }
        if (typeof systemNotifications !== "undefined") {
            user.notificationPreferences.systemNotifications = systemNotifications;
        }

        await user.save();

        logger.info(`⚙️ Notification preferences updated: ${user.email}`);

        return successResponse(
            res, { preferences: user.notificationPreferences },
            "Notification preferences updated successfully"
        );
    } catch (error) {
        logger.error(`Update notification preferences error: ${error.message}`);
        return errorResponse(res, error.message, 500);
    }
};