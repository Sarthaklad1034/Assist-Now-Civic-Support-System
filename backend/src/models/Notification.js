// backend/src/models/Notification.js

const mongoose = require("mongoose");

/**
 * Notification Model Schema
 * Manages all types of notifications (push, email, SMS, in-app)
 */

const notificationSchema = new mongoose.Schema({
    // Recipient Information
    recipient: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: [true, "Recipient is required"],
        index: true,
    },

    // Notification Type
    type: {
        type: String,
        enum: {
            values: [
                "complaint_submitted",
                "complaint_assigned",
                "complaint_in_progress",
                "complaint_resolved",
                "complaint_rejected",
                "complaint_update",
                "feedback_request",
                "feedback_response",
                "sla_warning",
                "sla_breached",
                "nearby_complaint",
                "department_announcement",
                "system_update",
                "account_verification",
                "password_reset",
                "welcome",
                "reminder",
                "achievement",
                "general",
            ],
            message: "{VALUE} is not a valid notification type",
        },
        required: true,
        index: true,
    },

    // Notification Channel
    channels: [{
        type: String,
        enum: ["push", "email", "sms", "in_app"],
        required: true,
    }, ],

    // Notification Content
    title: {
        type: String,
        required: [true, "Notification title is required"],
        trim: true,
        maxlength: [100, "Title cannot exceed 100 characters"],
    },

    body: {
        type: String,
        required: [true, "Notification body is required"],
        trim: true,
        maxlength: [500, "Body cannot exceed 500 characters"],
    },

    // Rich content for in-app notifications
    data: {
        complaintId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Complaint",
        },
        departmentId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Department",
        },
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
        },
        actionUrl: String,
        imageUrl: String,
        metadata: mongoose.Schema.Types.Mixed,
    },

    // Priority Level
    priority: {
        type: String,
        enum: ["low", "medium", "high", "urgent"],
        default: "medium",
        index: true,
    },

    // Status Tracking
    status: {
        type: String,
        enum: ["pending", "sent", "delivered", "read", "failed"],
        default: "pending",
        index: true,
    },

    // Delivery Status per Channel
    deliveryStatus: {
        push: {
            sent: { type: Boolean, default: false },
            sentAt: Date,
            delivered: { type: Boolean, default: false },
            deliveredAt: Date,
            error: String,
        },
        email: {
            sent: { type: Boolean, default: false },
            sentAt: Date,
            delivered: { type: Boolean, default: false },
            deliveredAt: Date,
            opened: { type: Boolean, default: false },
            openedAt: Date,
            error: String,
        },
        sms: {
            sent: { type: Boolean, default: false },
            sentAt: Date,
            delivered: { type: Boolean, default: false },
            deliveredAt: Date,
            error: String,
        },
        in_app: {
            sent: { type: Boolean, default: false },
            sentAt: Date,
            read: { type: Boolean, default: false },
            readAt: Date,
        },
    },

    // Read Status (for in-app notifications)
    isRead: {
        type: Boolean,
        default: false,
        index: true,
    },

    readAt: Date,

    // Interaction Tracking
    isClicked: {
        type: Boolean,
        default: false,
    },

    clickedAt: Date,

    // Action Button (optional)
    action: {
        label: String,
        url: String,
        type: {
            type: String,
            enum: ["navigate", "external", "deeplink"],
        },
    },

    // Scheduled Delivery
    scheduledFor: {
        type: Date,
        index: true,
    },

    isScheduled: {
        type: Boolean,
        default: false,
    },

    // Batch Information (for bulk notifications)
    batchId: {
        type: String,
        index: true,
    },

    // Expiry
    expiresAt: {
        type: Date,
        index: true,
    },

    isExpired: {
        type: Boolean,
        default: false,
    },

    // Template Information
    template: {
        name: String,
        variables: mongoose.Schema.Types.Mixed,
    },

    // Retry Information (for failed notifications)
    retryCount: {
        type: Number,
        default: 0,
        max: 3,
    },

    lastRetryAt: Date,

    // Grouping (for notification grouping in UI)
    groupKey: {
        type: String,
        index: true,
    },

    // Category (for filtering)
    category: {
        type: String,
        enum: [
            "complaint",
            "feedback",
            "system",
            "account",
            "reminder",
            "announcement",
            "alert",
        ],
        default: "complaint",
        index: true,
    },

    // Metadata
    metadata: {
        deviceType: String,
        deviceToken: String,
        platform: String,
        appVersion: String,
        sentVia: String, // Service used (Firebase, Nodemailer, etc.)
    },

    // Soft Delete
    isDeleted: {
        type: Boolean,
        default: false,
        index: true,
    },

    deletedAt: Date,
}, {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
});

// ============================================
// INDEXES for Performance
// ============================================
notificationSchema.index({ recipient: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, category: 1, createdAt: -1 });
notificationSchema.index({ status: 1, scheduledFor: 1 });
notificationSchema.index({ batchId: 1 });
notificationSchema.index({ expiresAt: 1 });
notificationSchema.index({ type: 1, status: 1 });
notificationSchema.index({ isDeleted: 1, createdAt: -1 });

// TTL Index - Auto-delete expired notifications after 90 days
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

// ============================================
// VIRTUAL PROPERTIES
// ============================================

// Check if notification is deliverable
notificationSchema.virtual("isDeliverable").get(function() {
    if (this.isExpired) return false;
    if (this.isDeleted) return false;
    if (this.expiresAt && this.expiresAt < new Date()) return false;
    return ["pending", "failed"].includes(this.status);
});

// Check if all channels are delivered
notificationSchema.virtual("isFullyDelivered").get(function() {
    const allDelivered = this.channels.every((channel) => {
        return (
            (this.deliveryStatus[channel] &&
                this.deliveryStatus[channel].delivered) ||
            (this.deliveryStatus[channel] && this.deliveryStatus[channel].sent)
        );
    });
    return allDelivered;
});

// Get time since creation
notificationSchema.virtual("age").get(function() {
    const ageMs = Date.now() - this.createdAt.getTime();
    const hours = Math.floor(ageMs / (1000 * 60 * 60));
    if (hours < 1) return "Just now";
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
});

// ============================================
// MIDDLEWARE
// ============================================

// Check expiry before save
notificationSchema.pre("save", function(next) {
    if (this.expiresAt && this.expiresAt < new Date() && !this.isExpired) {
        this.isExpired = true;
    }
});

// Set default expiry (30 days from creation)
notificationSchema.pre("save", function(next) {
    if (this.isNew && !this.expiresAt) {
        this.expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    }
});

// ============================================
// INSTANCE METHODS
// ============================================

/**
 * Mark notification as read
 */
notificationSchema.methods.markAsRead = function() {
    if (!this.isRead) {
        this.isRead = true;
        this.readAt = new Date();
        if (this.deliveryStatus.in_app) {
            this.deliveryStatus.in_app.read = true;
            this.deliveryStatus.in_app.readAt = new Date();
        }
        this.status = "read";
    }
};

/**
 * Mark notification as clicked
 */
notificationSchema.methods.markAsClicked = function() {
    if (!this.isClicked) {
        this.isClicked = true;
        this.clickedAt = new Date();
    }
};

/**
 * Mark notification as delivered for a specific channel
 * @param {String} channel - Channel name (push/email/sms/in_app)
 */
notificationSchema.methods.markAsDelivered = function(channel) {
    if (this.deliveryStatus[channel]) {
        this.deliveryStatus[channel].delivered = true;
        this.deliveryStatus[channel].deliveredAt = new Date();

        // Update overall status
        if (this.status === "pending" || this.status === "sent") {
            this.status = "delivered";
        }
    }
};

/**
 * Mark notification as sent for a specific channel
 * @param {String} channel - Channel name
 */
notificationSchema.methods.markAsSent = function(channel) {
    if (this.deliveryStatus[channel]) {
        this.deliveryStatus[channel].sent = true;
        this.deliveryStatus[channel].sentAt = new Date();

        if (this.status === "pending") {
            this.status = "sent";
        }
    }
};

/**
 * Mark notification as failed for a specific channel
 * @param {String} channel - Channel name
 * @param {String} error - Error message
 */
notificationSchema.methods.markAsFailed = function(channel, error) {
    if (this.deliveryStatus[channel]) {
        this.deliveryStatus[channel].error = error;
    }

    // Increment retry count
    this.retryCount += 1;
    this.lastRetryAt = new Date();

    // If all channels failed or max retries reached
    if (this.retryCount >= 3) {
        this.status = "failed";
    }
};

/**
 * Soft delete notification
 */
notificationSchema.methods.softDelete = function() {
    this.isDeleted = true;
    this.deletedAt = new Date();
};

/**
 * Restore soft-deleted notification
 */
notificationSchema.methods.restore = function() {
    this.isDeleted = false;
    this.deletedAt = null;
};

/**
 * Check if notification can be retried
 * @returns {Boolean}
 */
notificationSchema.methods.canRetry = function() {
    return this.status === "failed" && this.retryCount < 3;
};

/**
 * Get notification for display
 * @returns {Object} - Formatted notification
 */
notificationSchema.methods.toDisplayObject = function() {
    return {
        id: this._id,
        title: this.title,
        body: this.body,
        type: this.type,
        category: this.category,
        priority: this.priority,
        isRead: this.isRead,
        createdAt: this.createdAt,
        age: this.age,
        data: this.data,
        action: this.action,
    };
};

// ============================================
// STATIC METHODS
// ============================================

/**
 * Get unread notifications for a user
 * @param {String} userId - User ID
 * @param {Object} options - Query options
 * @returns {Promise<Array>} - Array of notifications
 */
notificationSchema.statics.getUnreadNotifications = async function(
    userId,
    options = {}
) {
    const { limit = 20, skip = 0 } = options;

    return await this.find({
            recipient: userId,
            isRead: false,
            isDeleted: false,
            isExpired: false,
        })
        .sort({ priority: -1, createdAt: -1 })
        .limit(limit)
        .skip(skip)
        .populate("data.complaintId", "complaintId title status")
        .populate("data.departmentId", "name code");
};

/**
 * Get notifications by category
 * @param {String} userId - User ID
 * @param {String} category - Notification category
 * @param {Object} options - Query options
 * @returns {Promise<Array>} - Array of notifications
 */
notificationSchema.statics.getByCategory = async function(
    userId,
    category,
    options = {}
) {
    const { limit = 20, skip = 0 } = options;

    return await this.find({
            recipient: userId,
            category,
            isDeleted: false,
        })
        .sort({ createdAt: -1 })
        .limit(limit)
        .skip(skip);
};

/**
 * Get unread count for a user
 * @param {String} userId - User ID
 * @returns {Promise<Number>} - Count of unread notifications
 */
notificationSchema.statics.getUnreadCount = async function(userId) {
    return await this.countDocuments({
        recipient: userId,
        isRead: false,
        isDeleted: false,
        isExpired: false,
    });
};

/**
 * Mark all notifications as read for a user
 * @param {String} userId - User ID
 * @param {String} category - Optional category filter
 * @returns {Promise<Object>} - Update result
 */
notificationSchema.statics.markAllAsRead = async function(
    userId,
    category = null
) {
    const query = {
        recipient: userId,
        isRead: false,
        isDeleted: false,
    };

    if (category) {
        query.category = category;
    }

    return await this.updateMany(query, {
        $set: {
            isRead: true,
            readAt: new Date(),
            status: "read",
        },
    });
};

/**
 * Get scheduled notifications ready to send
 * @returns {Promise<Array>} - Array of notifications to send
 */
notificationSchema.statics.getScheduledForDelivery = async function() {
    return await this.find({
        isScheduled: true,
        scheduledFor: { $lte: new Date() },
        status: "pending",
        isDeleted: false,
        isExpired: false,
    }).populate(
        "recipient",
        "fcmTokens email phoneNumber notificationPreferences"
    );
};

/**
 * Get failed notifications that can be retried
 * @returns {Promise<Array>} - Array of notifications to retry
 */
notificationSchema.statics.getFailedForRetry = async function() {
    return await this.find({
        status: "failed",
        retryCount: { $lt: 3 },
        isDeleted: false,
        isExpired: false,
    }).populate("recipient", "fcmTokens email phoneNumber");
};

/**
 * Clean up expired notifications
 * @returns {Promise<Object>} - Deletion result
 */
notificationSchema.statics.cleanupExpired = async function() {
    return await this.deleteMany({
        $or: [{ isExpired: true }, { expiresAt: { $lt: new Date() } }],
    });
};

/**
 * Get notification statistics for a user
 * @param {String} userId - User ID
 * @param {Date} startDate - Start date
 * @param {Date} endDate - End date
 * @returns {Promise<Object>} - Statistics object
 */
notificationSchema.statics.getUserStats = async function(
    userId,
    startDate,
    endDate
) {
    const stats = await this.aggregate([{
            $match: {
                recipient: mongoose.Types.ObjectId(userId),
                createdAt: { $gte: startDate, $lte: endDate },
                isDeleted: false,
            },
        },
        {
            $group: {
                _id: null,
                total: { $sum: 1 },
                read: { $sum: { $cond: ["$isRead", 1, 0] } },
                clicked: { $sum: { $cond: ["$isClicked", 1, 0] } },
                byCategory: {
                    $push: {
                        category: "$category",
                        count: 1,
                    },
                },
                byType: {
                    $push: {
                        type: "$type",
                        count: 1,
                    },
                },
            },
        },
    ]);

    return stats.length > 0 ? stats[0] : null;
};

/**
 * Get notifications by batch
 * @param {String} batchId - Batch ID
 * @returns {Promise<Array>} - Array of notifications
 */
notificationSchema.statics.getByBatch = async function(batchId) {
    return await this.find({ batchId }).populate(
        "recipient",
        "fullName email phoneNumber"
    );
};

/**
 * Create bulk notifications
 * @param {Array} notificationsData - Array of notification objects
 * @returns {Promise<Array>} - Created notifications
 */
notificationSchema.statics.createBulk = async function(notificationsData) {
    return await this.insertMany(notificationsData, { ordered: false });
};

// ============================================
// MODEL EXPORT
// ============================================

const Notification = mongoose.model("Notification", notificationSchema);

module.exports = Notification;