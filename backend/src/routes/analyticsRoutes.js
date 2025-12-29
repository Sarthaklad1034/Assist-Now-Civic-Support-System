// backend/src/routes/analyticsRoutes.js

const express = require("express");
const router = express.Router();

// Middleware
const { protect, restrictTo } = require("../middleware/authMiddleware");

/**
 * Analytics Routes (Stub - Disabled)
 * Analytics feature is currently disabled
 */

/**
 * @route   GET /api/analytics
 * @desc    Analytics disabled message
 * @access  Private
 */
router.get("/", protect, (req, res) => {
  res.status(200).json({
    success: true,
    message: "Analytics feature is currently disabled",
    data: null,
  });
});

/**
 * @route   GET /api/analytics/statistics
 * @desc    Analytics disabled message
 * @access  Private (Admin)
 */
router.get("/statistics", protect, restrictTo("admin"), (req, res) => {
  res.status(200).json({
    success: true,
    message: "Analytics statistics are currently disabled",
    data: {
      total: 0,
      pending: 0,
      resolved: 0,
    },
  });
});

module.exports = router;
