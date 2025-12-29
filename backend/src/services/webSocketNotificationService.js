// backend/src/services/webSocketNotificationService.js

const {
    emitToUser,
    emitToMultipleUsers,
    emitToRole,
    emitToDepartment,
    broadcast,
    isUserOnline,
    emitNotificationToUser, // Keep for backward compatibility
} = require("../sockets/socketHandler");
const Notification = require("../models/Notification");
const User = require("../models/User");
const emailService = require("./emailService");
const logger = require("../utils/logger");

/**
 * WebSocket Notification Service
 * Handles real-time notifications via WebSocket
 */

class WebSocketNotificationService {
    /**
     * Send notification to a single user
     * @param {String} userId - User ID
     * @param {Object} notificationData - Notification content
     * @returns {Promise<Object>} - Send result
     */
    async sendToUser(userId, notificationData) {
        try {
            const user = await User.findById(userId);

            if (!user) {
                throw new Error("User not found");
            }

            // Check notification preferences
            if (!this.shouldSendNotification(user, notificationData.type)) {
                logger.info(`Notification blocked by user preferences: ${userId}`);
                return { success: false, reason: "User preferences" };
            }

            // Create notification record
            const notification = await this.createNotificationRecord(
                userId,
                notificationData
            );

            // Check if user is online
            const online = await isUserOnline(userId);

            if (online) {
                // Send via WebSocket
                emitToUser(userId, "notification", {
                    id: notification._id.toString(),
                    type: notificationData.type,
                    category: notificationData.category,
                    priority: notificationData.priority,
                    title: notificationData.title,
                    body: notificationData.body,
                    data: notificationData.data,
                    createdAt: notification.createdAt,
                    action: notificationData.action,
                });

                // Mark as sent and delivered
                notification.markAsSent("push");
                notification.markAsDelivered("push");
                await notification.save();

                logger.info(`✅ WebSocket notification sent to user: ${userId}`);

                return {
                    success: true,
                    notificationId: notification._id,
                    deliveryMethod: "websocket",
                };
            } else {
                // User offline - send email if enabled
                if (
                    notificationData.channels.includes("email") &&
                    user.notificationPreferences.email
                ) {
                    await this.sendEmailNotification(user, notificationData);
                }

                // Keep notification pending for when user comes online
                logger.info(`User offline, notification saved: ${userId}`);

                return {
                    success: true,
                    notificationId: notification._id,
                    deliveryMethod: "stored",
                };
            }
        } catch (error) {
            logger.error(`WebSocket notification error: ${error.message}`);
            throw error;
        }
    }

    /**
     * Send notification to multiple users
     * @param {Array} userIds - Array of user IDs
     * @param {Object} notificationData - Notification content
     * @returns {Promise<Object>} - Batch send result
     */
    async sendToMultipleUsers(userIds, notificationData) {
        try {
            const users = await User.find({ _id: { $in: userIds } });

            if (users.length === 0) {
                throw new Error("No users found");
            }

            const batchId = `batch_${Date.now()}`;
            const results = {
                sent: 0,
                stored: 0,
                failed: 0,
            };

            // Create notification records for all users
            const notificationPromises = users.map((user) =>
                this.createNotificationRecord(user._id, {
                    ...notificationData,
                    batchId,
                })
            );

            const notifications = await Promise.all(notificationPromises);

            // Send to online users via WebSocket
            const onlineUserIds = [];
            for (const user of users) {
                if (this.shouldSendNotification(user, notificationData.type)) {
                    const online = await isUserOnline(user._id.toString());
                    if (online) {
                        onlineUserIds.push(user._id.toString());
                        results.sent++;
                    } else {
                        results.stored++;
                    }
                }
            }

            if (onlineUserIds.length > 0) {
                const notificationPayload = {
                    id: notifications[0]._id.toString(),
                    type: notificationData.type,
                    category: notificationData.category,
                    priority: notificationData.priority,
                    title: notificationData.title,
                    body: notificationData.body,
                    data: notificationData.data,
                    createdAt: notifications[0].createdAt,
                };

                onlineUserIds.forEach((userId) => {
                    emitToUser(userId, "notification", notificationPayload);
                });

                // Update notification statuses
                await Notification.updateMany({
                    _id: { $in: notifications.map((n) => n._id) },
                    recipient: { $in: onlineUserIds },
                }, {
                    $set: {
                        "deliveryStatus.push.sent": true,
                        "deliveryStatus.push.sentAt": new Date(),
                        "deliveryStatus.push.delivered": true,
                        "deliveryStatus.push.deliveredAt": new Date(),
                        status: "delivered",
                    },
                });
            }

            logger.info(
                `📤 Batch notification: ${results.sent} sent, ${results.stored} stored`
            );

            return {
                success: true,
                successCount: results.sent,
                storedCount: results.stored,
                failureCount: results.failed,
                batchId,
            };
        } catch (error) {
            logger.error(`Batch WebSocket notification error: ${error.message}`);
            throw error;
        }
    }

    /**
     * Send notification to all users with specific role
     * @param {String} role - User role
     * @param {Object} notificationData - Notification content
     * @returns {Promise<Object>} - Send result
     */
    async sendToRole(role, notificationData) {
        try {
            const users = await User.find({ role, isActive: true });
            const userIds = users.map((u) => u._id.toString());

            // Create notifications for all users
            const batchId = `role_${role}_${Date.now()}`;
            const notificationPromises = userIds.map((userId) =>
                this.createNotificationRecord(userId, {
                    ...notificationData,
                    batchId,
                })
            );

            await Promise.all(notificationPromises);

            // Send via WebSocket to role room
            emitToRole(role, "notification", {
                type: notificationData.type,
                category: notificationData.category,
                priority: notificationData.priority,
                title: notificationData.title,
                body: notificationData.body,
                data: notificationData.data,
                createdAt: new Date(),
            });

            logger.info(`📤 Role notification sent to: ${role}`);

            return {
                success: true,
                recipientCount: users.length,
                batchId,
            };
        } catch (error) {
            logger.error(`Role notification error: ${error.message}`);
            throw error;
        }
    }

    /**
     * Send notification to department
     * @param {String} departmentId - Department ID
     * @param {Object} notificationData - Notification content
     * @returns {Promise<Object>} - Send result
     */
    async sendToDepartment(departmentId, notificationData) {
        try {
            const users = await User.find({
                department: departmentId,
                isActive: true,
            });

            const userIds = users.map((u) => u._id.toString());

            // Create notifications
            const batchId = `dept_${departmentId}_${Date.now()}`;
            const notificationPromises = userIds.map((userId) =>
                this.createNotificationRecord(userId, {
                    ...notificationData,
                    batchId,
                })
            );

            await Promise.all(notificationPromises);

            // Send via WebSocket to department room
            emitToDepartment(departmentId, "notification", {
                type: notificationData.type,
                category: notificationData.category,
                priority: notificationData.priority,
                title: notificationData.title,
                body: notificationData.body,
                data: notificationData.data,
                createdAt: new Date(),
            });

            logger.info(`📤 Department notification sent to: ${departmentId}`);

            return {
                success: true,
                recipientCount: users.length,
                batchId,
            };
        } catch (error) {
            logger.error(`Department notification error: ${error.message}`);
            throw error;
        }
    }

    /**
     * Broadcast notification to all users
     * @param {Object} notificationData - Notification content
     * @returns {Promise<Object>} - Send result
     */
    async broadcastToAll(notificationData) {
        try {
            const users = await User.find({ isActive: true });
            const userIds = users.map((u) => u._id.toString());

            // Create notifications for all users
            const batchId = `broadcast_${Date.now()}`;
            const notificationPromises = userIds.map((userId) =>
                this.createNotificationRecord(userId, {
                    ...notificationData,
                    batchId,
                })
            );

            await Promise.all(notificationPromises);

            // Broadcast via WebSocket
            broadcast("notification", {
                type: notificationData.type,
                category: notificationData.category,
                priority: notificationData.priority,
                title: notificationData.title,
                body: notificationData.body,
                data: notificationData.data,
                createdAt: new Date(),
            });

            logger.info(`📢 Broadcast notification sent to all users`);

            return {
                success: true,
                recipientCount: users.length,
                batchId,
            };
        } catch (error) {
            logger.error(`Broadcast notification error: ${error.message}`);
            throw error;
        }
    }

    /**
     * Send complaint status update notification
     */
    async sendComplaintStatusUpdate(userId, complaint, newStatus) {
        const statusMessages = {
            under_review: {
                title: "Complaint Under Review",
                body: `Your complaint #${complaint.complaintId} is being reviewed.`,
            },
            assigned: {
                title: "Complaint Assigned",
                body: `Your complaint #${complaint.complaintId} has been assigned to ${
          complaint.department?.name || "a department"
        }.`,
            },
            in_progress: {
                title: "Work In Progress",
                body: `Resolution work for complaint #${complaint.complaintId} has started!`,
            },
            resolved: {
                title: "Complaint Resolved! 🎉",
                body: `Great news! Your complaint #${complaint.complaintId} has been resolved.`,
            },
            rejected: {
                title: "Complaint Update",
                body: `Your complaint #${complaint.complaintId} status has been updated.`,
            },
        };

        const message = statusMessages[newStatus] || {
            title: "Complaint Update",
            body: `Status updated for complaint #${complaint.complaintId}`,
        };

        return await this.sendToUser(userId, {
            type: "complaint_update",
            category: "complaint",
            priority: newStatus === "resolved" ? "high" : "medium",
            title: message.title,
            body: message.body,
            data: {
                complaintId: complaint._id.toString(),
                complaintNumber: complaint.complaintId,
                status: newStatus,
                actionUrl: `/complaints/${complaint._id}`,
            },
            channels: ["push", "in_app"],
        });
    }

    /**
     * Send pending notifications to user (when they come online)
     * @param {String} userId - User ID
     */
    async sendPendingNotifications(userId) {
        try {
            const pendingNotifications = await Notification.find({
                    recipient: userId,
                    status: "pending",
                    isDeleted: false,
                    isExpired: false,
                })
                .sort({ createdAt: -1 })
                .limit(20);

            if (pendingNotifications.length > 0) {
                for (const notification of pendingNotifications) {
                    emitToUser(userId, "notification", notification.toDisplayObject());

                    notification.markAsSent("push");
                    notification.markAsDelivered("push");
                    await notification.save();
                }

                logger.info(
                    `📬 Sent ${pendingNotifications.length} pending notifications to ${userId}`
                );
            }

            return {
                success: true,
                count: pendingNotifications.length,
            };
        } catch (error) {
            logger.error(`Send pending notifications error: ${error.message}`);
            throw error;
        }
    }

    /**
     * Create notification record in database
     */
    async createNotificationRecord(userId, data) {
        const notification = new Notification({
            recipient: userId,
            type: data.type,
            category: data.category || "general",
            priority: data.priority || "medium",
            title: data.title,
            body: data.body,
            channels: data.channels || ["push", "in_app"],
            data: data.data || {},
            batchId: data.batchId,
            action: data.action,
            status: "pending",
        });

        return await notification.save();
    }

    /**
     * Send email notification as fallback
     */
    async sendEmailNotification(user, notificationData) {
        try {
            await emailService.sendEmail({
                to: user.email,
                subject: notificationData.title,
                html: `
          <h2>${notificationData.title}</h2>
          <p>${notificationData.body}</p>
          <p style="color: #666; font-size: 12px;">
            This notification was sent because you were offline.
          </p>
        `,
                text: notificationData.body,
            });

            logger.info(`📧 Fallback email sent to: ${user.email}`);
        } catch (error) {
            logger.error(`Email fallback error: ${error.message}`);
        }
    }

    /**
     * Check if notification should be sent based on user preferences
     */
    shouldSendNotification(user, notificationType) {
        if (!user.notificationPreferences) {
            return true;
        }

        const prefs = user.notificationPreferences;

        if (!prefs.push) {
            return false;
        }

        const typeMap = {
            complaint_update: prefs.complaintUpdates,
            complaint_assigned: prefs.complaintUpdates,
            complaint_resolved: prefs.complaintUpdates,
            feedback_request: prefs.feedbackRequests,
            nearby_complaint: prefs.nearbyComplaints,
            department_announcement: prefs.departmentAnnouncements,
            system_update: prefs.systemNotifications,
        };

        return typeMap[notificationType] !== false;
    }
}

// Export singleton instance
module.exports = new WebSocketNotificationService();