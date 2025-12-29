// backend/src/routes/authRoutes.js

const express = require("express");
const router = express.Router();
const authController = require("../controllers/authController");
const { protect } = require("../middleware/authMiddleware");
const { validateAuth } = require("../middleware/validationMiddleware");

/**
 * Authentication Routes
 * Base URL: /api/auth
 */

/**
 * @route   POST /api/auth/register
 * @desc    Register a new user (citizen)
 * @access  Public
 * @body    { fullName, email, phoneNumber, password, address }
 */
router.post("/register", ...validateAuth.register, authController.register);

/**
 * @route   POST /api/auth/login
 * @desc    Login user with email/phone and password
 * @access  Public
 * @body    { identifier, password, fcmToken?, deviceType? }
 */
router.post("/login", validateAuth.login, authController.login);

/**
 * @route   POST /api/auth/verify-email
 * @desc    Verify user email with OTP
 * @access  Public
 * @body    { email, otp }
 */
router.post(
  "/verify-email",
  validateAuth.verifyEmail,
  authController.verifyEmail
);

/**
 * @route   POST /api/auth/resend-verification
 * @desc    Resend email verification OTP
 * @access  Public
 * @body    { email }
 */
router.post(
  "/resend-verification",
  validateAuth.resendVerification,
  authController.resendVerification
);

/**
 * @route   POST /api/auth/forgot-password
 * @desc    Request password reset OTP
 * @access  Public
 * @body    { email }
 */
router.post(
  "/forgot-password",
  validateAuth.forgotPassword,
  authController.forgotPassword
);

/**
 * @route   POST /api/auth/reset-password
 * @desc    Reset password using OTP
 * @access  Public
 * @body    { email, otp, newPassword }
 */
router.post(
  "/reset-password",
  validateAuth.resetPassword,
  authController.resetPassword
);

/**
 * @route   POST /api/auth/change-password
 * @desc    Change password (authenticated user)
 * @access  Private
 * @body    { currentPassword, newPassword }
 */
router.post(
  "/change-password",
  protect,
  validateAuth.changePassword,
  authController.changePassword
);

/**
 * @route   POST /api/auth/refresh-token
 * @desc    Refresh access token using refresh token
 * @access  Public
 * @body    { refreshToken }
 */
router.post(
  "/refresh-token",
  validateAuth.refreshToken,
  authController.refreshToken
);

/**
 * @route   POST /api/auth/logout
 * @desc    Logout user (remove FCM token)
 * @access  Private
 * @body    { fcmToken? }
 */
router.post("/logout", protect, authController.logout);

/**
 * @route   GET /api/auth/me
 * @desc    Get current user profile
 * @access  Private
 */
router.get("/me", protect, authController.getMe);

module.exports = router;
