// backend/src/routes/notificationRoutes.js

const express = require("express");
const router = express.Router();

// Middleware
const { protect, restrictTo } = require("../middleware/authMiddleware");

// Controllers
const {
  getUserNotifications,
  getUnreadNotifications,
  getUnreadCount,
  getNotificationById,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  deleteMultipleNotifications,
  clearAllNotifications,
  getNotificationsByCategory,
  sendNotification,
  broadcastNotification,
  getUserNotificationStats,
  trackNotificationClick,
  getNotificationsByBatch,
  sendTestNotification,
  getNotificationPreferences,
} = require("../controllers/notificationController");

/**
 * Notification Routes
 * All routes require authentication
 */

// ==================== USER NOTIFICATION ROUTES ====================

/**
 * @route   GET /api/notifications
 * @desc    Get user's notifications (with filters and pagination)
 * @access  Private
 */
router.get("/", protect, getUserNotifications);

/**
 * @route   GET /api/notifications/unread
 * @desc    Get unread notifications
 * @access  Private
 */
router.get("/unread", protect, getUnreadNotifications);

/**
 * @route   GET /api/notifications/count
 * @desc    Get unread notification count
 * @access  Private
 */
router.get("/count", protect, getUnreadCount);

/**
 * @route   GET /api/notifications/preferences
 * @desc    Get notification preferences
 * @access  Private
 */
router.get("/preferences", protect, getNotificationPreferences);

/**
 * @route   GET /api/notifications/statistics
 * @desc    Get notification statistics for user
 * @access  Private
 */
router.get("/statistics", protect, getUserNotificationStats);

/**
 * @route   GET /api/notifications/category/:category
 * @desc    Get notifications by category
 * @access  Private
 */
router.get("/category/:category", protect, getNotificationsByCategory);

/**
 * @route   GET /api/notifications/:id
 * @desc    Get notification by ID
 * @access  Private
 */
router.get("/:id", protect, getNotificationById);

/**
 * @route   PUT /api/notifications/:id/read
 * @desc    Mark notification as read
 * @access  Private
 */
router.put("/:id/read", protect, markAsRead);

/**
 * @route   PUT /api/notifications/mark-all-read
 * @desc    Mark all notifications as read
 * @access  Private
 */
router.put("/mark-all-read", protect, markAllAsRead);

/**
 * @route   POST /api/notifications/:id/click
 * @desc    Track notification click
 * @access  Private
 */
router.post("/:id/click", protect, trackNotificationClick);

/**
 * @route   DELETE /api/notifications/:id
 * @desc    Delete notification (soft delete)
 * @access  Private
 */
router.delete("/:id", protect, deleteNotification);

/**
 * @route   DELETE /api/notifications
 * @desc    Delete multiple notifications (soft delete)
 * @access  Private
 */
router.delete("/", protect, deleteMultipleNotifications);

/**
 * @route   DELETE /api/notifications/clear-all
 * @desc    Clear all notifications (soft delete all)
 * @access  Private
 */
router.delete("/clear-all", protect, clearAllNotifications);

// ==================== ADMIN NOTIFICATION ROUTES ====================

/**
 * @route   POST /api/notifications/send
 * @desc    Send notification to user(s)
 * @access  Private (Admin)
 */
router.post("/send", protect, restrictTo("admin", "staff"), sendNotification);

/**
 * @route   POST /api/notifications/broadcast
 * @desc    Broadcast notification to all users
 * @access  Private (Admin)
 */
router.post("/broadcast", protect, restrictTo("admin"), broadcastNotification);

/**
 * @route   POST /api/notifications/test
 * @desc    Send test notification
 * @access  Private (Admin)
 */
router.post(
  "/test",
  protect,
  restrictTo("admin", "staff"),
  sendTestNotification
);

/**
 * @route   GET /api/notifications/batch/:batchId
 * @desc    Get notifications by batch ID
 * @access  Private (Admin)
 */
router.get(
  "/batch/:batchId",
  protect,
  restrictTo("admin"),
  getNotificationsByBatch
);

module.exports = router;
