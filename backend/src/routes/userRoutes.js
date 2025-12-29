// backend/src/routes/userRoutes.js

const express = require("express");
const router = express.Router();
const userController = require("../controllers/userController");
const { protect, restrictTo } = require("../middleware/authMiddleware");
const { validateUser } = require("../middleware/validationMiddleware");
const { uploadProfileImage } = require("../middleware/uploadMiddleware");

/**
 * User Routes
 * Base URL: /api/users
 */

// =============================================
// CURRENT USER ROUTES (All Authenticated Users)
// =============================================

/**
 * @route   GET /api/users/check-role
 * @desc    Check current user's role (debug endpoint)
 * @access  Private
 */
router.get("/check-role", protect, userController.checkMyRole);

/**
 * @route   GET /api/users/profile
 * @desc    Get current user's complete profile
 * @access  Private
 */
router.get("/profile", protect, userController.getProfile);

/**
 * @route   PUT /api/users/profile
 * @desc    Update current user profile
 * @access  Private
 * @body    { fullName?, phoneNumber?, address?, profileImage? }
 */
router.put(
  "/profile",
  protect,
  uploadProfileImage,
  validateUser.updateProfile,
  userController.updateProfile
);

/**
 * @route   GET /api/users/statistics
 * @desc    Get current user statistics
 * @access  Private
 */
router.get("/statistics", protect, userController.getUserStatistics);

/**
 * @route   PUT /api/users/notification-preferences
 * @desc    Update notification preferences
 * @access  Private
 * @body    { email?, sms?, push? }
 */
router.put(
  "/notification-preferences",
  protect,
  validateUser.notificationPreferences,
  userController.updateNotificationPreferences
);

/**
 * @route   POST /api/users/fcm-token
 * @desc    Register FCM token for push notifications
 * @access  Private
 * @body    { fcmToken, deviceType? }
 */
router.post(
  "/fcm-token",
  protect,
  validateUser.fcmToken,
  userController.registerFCMToken
);

/**
 * @route   DELETE /api/users/fcm-token
 * @desc    Remove FCM token
 * @access  Private
 * @body    { fcmToken }
 */
router.delete(
  "/fcm-token",
  protect,
  validateUser.fcmToken,
  userController.removeFCMToken
);

// =============================================
// CITIZEN ROUTES
// =============================================

/**
 * @route   GET /api/users/my-complaints
 * @desc    Get all complaints submitted by current citizen
 * @access  Private (Citizen)
 * @query   status?, category?, page?, limit?, sortBy?, order?
 */
router.get(
  "/my-complaints",
  protect,
  restrictTo("citizen"),
  userController.getMyComplaints
);

// =============================================
// DEPARTMENT STAFF ROUTES
// =============================================

/**
 * @route   GET /api/users/assigned-complaints
 * @desc    Get complaints assigned to current staff member
 * @access  Private (Department Staff, Admin)
 * @query   status?, priority?, page?, limit?, sortBy?, order?
 */
router.get(
  "/assigned-complaints",
  protect,
  restrictTo("department_staff", "admin"),
  userController.getAssignedComplaints
);

// =============================================
// ADMIN ROUTES - User Management
// =============================================

/**
 * @route   GET /api/users
 * @desc    Get all users with filters (Admin only)
 * @access  Private (Admin)
 * @query   role?, department?, isActive?, page?, limit?, search?
 */
router.get(
  "/",
  protect,
  restrictTo("admin"),
  validateUser.getAll,
  userController.getAllUsers
);

/**
 * @route   GET /api/users/:id
 * @desc    Get user by ID (Admin only)
 * @access  Private (Admin)
 * @params  id - User ID
 */
router.get(
  "/:id",
  protect,
  restrictTo("admin"),
  validateUser.getById,
  userController.getUserById
);

/**
 * @route   PUT /api/users/:id/activate
 * @desc    Activate or deactivate user (Admin only)
 * @access  Private (Admin)
 * @body    { isActive }
 */
router.put(
  "/:id/activate",
  protect,
  restrictTo("admin"),
  validateUser.toggleStatus,
  userController.toggleUserStatus
);

/**
 * @route   PUT /api/users/:id/role
 * @desc    Update user role and department (Admin only)
 * @access  Private (Admin)
 * @body    { role, department?, designation? }
 */
router.put(
  "/:id/role",
  protect,
  restrictTo("admin"),
  validateUser.updateRole,
  userController.updateUserRole
);

/**
 * @route   DELETE /api/users/:id
 * @desc    Delete user account (Admin only)
 * @access  Private (Admin)
 * @params  id - User ID
 */
router.delete(
  "/:id",
  protect,
  restrictTo("admin"),
  validateUser.deleteUser,
  userController.deleteUser
);

module.exports = router;
