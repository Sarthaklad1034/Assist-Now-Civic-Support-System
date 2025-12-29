// backend/src/services/pushNotificationService.js
// WebSocket-based Push Notification Service (No Firebase/FCM)

const webSocketNotificationService = require("./webSocketNotificationService");
const Notification = require("../models/Notification");
const User = require("../models/User");
const logger = require("../utils/logger");

/**
 * Push Notification Service
 * Handles push notifications via WebSocket (Firebase/FCM disabled)
 * All notifications are sent in real-time through WebSocket connections
 */

class PushNotificationService {
    constructor() {
        this.isFirebaseEnabled = false;
        logger.info("📱 Push Notification Service initialized (WebSocket mode)");
    }

    /**
     * Send notification to a single user
     * @param {String} userId - User ID
     * @param {Object} notificationData - Notification content
     */
    async sendToUser(userId, notificationData) {
        try {
            // Use WebSocket service instead of Firebase
            return await webSocketNotificationService.sendToUser(
                userId,
                notificationData
            );
        } catch (error) {
            logger.error(`Push notification error: ${error.message}`);
            throw error;
        }
    }

    /**
     * Send notification to multiple users
     * @param {Array} userIds - Array of user IDs
     * @param {Object} notificationData - Notification content
     */
    async sendToMultipleUsers(userIds, notificationData) {
        try {
            return await webSocketNotificationService.sendToMultipleUsers(
                userIds,
                notificationData
            );
        } catch (error) {
            logger.error(`Batch push notification error: ${error.message}`);
            throw error;
        }
    }

    /**
     * Send complaint submitted notification
     */
    async sendComplaintSubmittedNotification(complaint) {
        try {
            const notificationData = {
                type: "complaint_submitted",
                category: "complaint",
                priority: "medium",
                title: "Complaint Submitted Successfully",
                body: `Your complaint #${complaint.complaintId} has been submitted and is under review.`,
                data: {
                    complaintId: complaint._id.toString(),
                    complaintNumber: complaint.complaintId,
                    status: complaint.status,
                    actionUrl: `/complaints/${complaint._id}`,
                },
                channels: ["push", "in_app"],
            };

            await this.sendToUser(complaint.citizen.toString(), notificationData);
            logger.info(
                `✅ Complaint submitted notification sent for ${complaint.complaintId}`
            );
        } catch (error) {
            logger.error(`Complaint submitted notification error: ${error.message}`);
        }
    }

    /**
     * Send complaint status update notification
     */
    async sendComplaintStatusUpdate(complaint, newStatus) {
        try {
            await webSocketNotificationService.sendComplaintStatusUpdate(
                complaint.citizen.toString(),
                complaint,
                newStatus
            );
        } catch (error) {
            logger.error(`Status update notification error: ${error.message}`);
        }
    }

    /**
     * Send complaint assigned notification
     */
    async sendComplaintAssignedNotification(complaint) {
        try {
            if (!complaint.assignedTo) return;

            const notificationData = {
                type: "complaint_assigned",
                category: "complaint",
                priority: "high",
                title: "New Complaint Assigned",
                body: `Complaint #${complaint.complaintId} has been assigned to you.`,
                data: {
                    complaintId: complaint._id.toString(),
                    complaintNumber: complaint.complaintId,
                    category: complaint.category,
                    priority: complaint.priority,
                    actionUrl: `/complaints/${complaint._id}`,
                },
                channels: ["push", "in_app"],
            };

            await this.sendToUser(complaint.assignedTo.toString(), notificationData);
            logger.info(
                `✅ Assignment notification sent for ${complaint.complaintId}`
            );
        } catch (error) {
            logger.error(`Assignment notification error: ${error.message}`);
        }
    }

    /**
     * Send complaint resolved notification
     */
    async sendComplaintResolvedNotification(complaint) {
        try {
            const notificationData = {
                type: "complaint_resolved",
                category: "complaint",
                priority: "high",
                title: "Complaint Resolved! 🎉",
                body: `Great news! Your complaint #${complaint.complaintId} has been resolved.`,
                data: {
                    complaintId: complaint._id.toString(),
                    complaintNumber: complaint.complaintId,
                    actionUrl: `/complaints/${complaint._id}`,
                },
                channels: ["push", "in_app", "email"],
            };

            await this.sendToUser(complaint.citizen.toString(), notificationData);
            logger.info(
                `✅ Resolution notification sent for ${complaint.complaintId}`
            );
        } catch (error) {
            logger.error(`Resolution notification error: ${error.message}`);
        }
    }

    /**
     * Send SLA warning notification
     */
    async sendSLAWarning(complaint) {
        try {
            if (!complaint.assignedTo) return;

            const hoursRemaining = Math.ceil(
                (complaint.sla.expectedResolutionTime - new Date()) / (1000 * 60 * 60)
            );

            const notificationData = {
                type: "sla_warning",
                category: "alert",
                priority: "urgent",
                title: "⚠️ SLA Warning",
                body: `Complaint #${complaint.complaintId} SLA expires in ${hoursRemaining} hours!`,
                data: {
                    complaintId: complaint._id.toString(),
                    complaintNumber: complaint.complaintId,
                    hoursRemaining,
                    actionUrl: `/complaints/${complaint._id}`,
                },
                channels: ["push", "in_app"],
            };

            await this.sendToUser(complaint.assignedTo.toString(), notificationData);
            logger.info(`⚠️ SLA warning sent for ${complaint.complaintId}`);
        } catch (error) {
            logger.error(`SLA warning notification error: ${error.message}`);
        }
    }

    /**
     * Send SLA breach notification
     */
    async sendSLABreach(complaint) {
        try {
            if (!complaint.assignedTo) return;

            const notificationData = {
                type: "sla_breached",
                category: "alert",
                priority: "urgent",
                title: "🚨 SLA Breached!",
                body: `URGENT: Complaint #${complaint.complaintId} has breached SLA!`,
                data: {
                    complaintId: complaint._id.toString(),
                    complaintNumber: complaint.complaintId,
                    breachedAt: complaint.sla.breachedAt,
                    actionUrl: `/complaints/${complaint._id}`,
                },
                channels: ["push", "in_app", "email"],
            };

            await this.sendToUser(complaint.assignedTo.toString(), notificationData);

            // Also notify admin
            const adminUsers = await User.find({ role: "admin", isActive: true });
            if (adminUsers.length > 0) {
                await this.sendToMultipleUsers(
                    adminUsers.map((u) => u._id.toString()),
                    notificationData
                );
            }

            logger.info(
                `🚨 SLA breach notification sent for ${complaint.complaintId}`
            );
        } catch (error) {
            logger.error(`SLA breach notification error: ${error.message}`);
        }
    }

    /**
     * Send feedback request notification
     */
    async sendFeedbackRequest(complaint) {
        try {
            const notificationData = {
                type: "feedback_request",
                category: "feedback",
                priority: "medium",
                title: "Feedback Requested",
                body: `Please provide feedback for complaint #${complaint.complaintId}`,
                data: {
                    complaintId: complaint._id.toString(),
                    complaintNumber: complaint.complaintId,
                    actionUrl: `/complaints/${complaint._id}/feedback`,
                },
                channels: ["push", "in_app"],
            };

            await this.sendToUser(complaint.citizen.toString(), notificationData);
            logger.info(`✅ Feedback request sent for ${complaint.complaintId}`);
        } catch (error) {
            logger.error(`Feedback request notification error: ${error.message}`);
        }
    }

    /**
     * Send new comment notification
     */
    async sendNewCommentNotification(complaint, comment, commentAuthor) {
        try {
            // Notify complaint owner
            if (complaint.citizen.toString() !== commentAuthor._id.toString()) {
                const notificationData = {
                    type: "complaint_update",
                    category: "complaint",
                    priority: "medium",
                    title: "New Comment on Your Complaint",
                    body: `${commentAuthor.fullName} commented on complaint #${complaint.complaintId}`,
                    data: {
                        complaintId: complaint._id.toString(),
                        complaintNumber: complaint.complaintId,
                        commentId: comment._id.toString(),
                        actionUrl: `/complaints/${complaint._id}#comment-${comment._id}`,
                    },
                    channels: ["push", "in_app"],
                };

                await this.sendToUser(complaint.citizen.toString(), notificationData);
            }

            // Notify assigned staff
            if (
                complaint.assignedTo &&
                complaint.assignedTo.toString() !== commentAuthor._id.toString()
            ) {
                const notificationData = {
                    type: "complaint_update",
                    category: "complaint",
                    priority: "medium",
                    title: "New Comment on Assigned Complaint",
                    body: `${commentAuthor.fullName} commented on complaint #${complaint.complaintId}`,
                    data: {
                        complaintId: complaint._id.toString(),
                        complaintNumber: complaint.complaintId,
                        commentId: comment._id.toString(),
                        actionUrl: `/complaints/${complaint._id}#comment-${comment._id}`,
                    },
                    channels: ["push", "in_app"],
                };

                await this.sendToUser(
                    complaint.assignedTo.toString(),
                    notificationData
                );
            }

            logger.info(`✅ Comment notification sent for ${complaint.complaintId}`);
        } catch (error) {
            logger.error(`Comment notification error: ${error.message}`);
        }
    }

    /**
     * Process scheduled notifications (called by cron job)
     */
    async processScheduledNotifications() {
        try {
            const scheduledNotifications =
                await Notification.getScheduledForDelivery();

            if (scheduledNotifications.length === 0) {
                logger.info("No scheduled notifications to process");
                return;
            }

            logger.info(
                `Processing ${scheduledNotifications.length} scheduled notifications`
            );

            for (const notification of scheduledNotifications) {
                try {
                    const notificationData = {
                        type: notification.type,
                        category: notification.category,
                        priority: notification.priority,
                        title: notification.title,
                        body: notification.body,
                        data: notification.data,
                        channels: notification.channels,
                    };

                    await this.sendToUser(
                        notification.recipient.toString(),
                        notificationData
                    );

                    notification.isScheduled = false;
                    notification.status = "sent";
                    await notification.save();
                } catch (error) {
                    logger.error(
                        `Failed to process scheduled notification ${notification._id}: ${error.message}`
                    );
                }
            }

            logger.info("✅ Scheduled notifications processed");
        } catch (error) {
            logger.error(`Process scheduled notifications error: ${error.message}`);
        }
    }

    /**
     * Send system announcement
     */
    async sendSystemAnnouncement(title, body, userRole = null) {
        try {
            const notificationData = {
                type: "system_update",
                category: "announcement",
                priority: "medium",
                title,
                body,
                channels: ["push", "in_app"],
            };

            if (userRole) {
                await webSocketNotificationService.sendToRole(
                    userRole,
                    notificationData
                );
            } else {
                await webSocketNotificationService.broadcastToAll(notificationData);
            }

            logger.info(`📢 System announcement sent`);
        } catch (error) {
            logger.error(`System announcement error: ${error.message}`);
        }
    }
}

// Export singleton instance
module.exports = new PushNotificationService();