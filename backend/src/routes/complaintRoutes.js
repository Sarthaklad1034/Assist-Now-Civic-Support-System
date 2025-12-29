// backend/src/routes/complaintRoutes.js

const express = require("express");
const router = express.Router();
const complaintController = require("../controllers/complaintController");
const {
  protect,
  restrictTo,
  optionalAuth,
} = require("../middleware/authMiddleware");

/**
 * Complaint Routes
 * All complaint-related endpoints
 */

// ============================================
// PUBLIC ROUTES (with optional auth)
// ============================================

/**
 * @route   GET /api/complaints/nearby
 * @desc    Get nearby complaints using geolocation
 * @access  Public (with optional auth for personalized results)
 */
router.get("/nearby", optionalAuth, complaintController.getNearbyComplaints);

// ============================================
// PROTECTED ROUTES (Authentication Required)
// ============================================

/**
 * @route   POST /api/complaints
 * @desc    Submit a new complaint
 * @access  Private (Citizen)
 */
router.post(
  "/",
  protect,
  restrictTo("citizen"),
  complaintController.createComplaint
);

/**
 * @route   GET /api/complaints
 * @desc    Get all complaints (filtered by user role)
 * @access  Private (All authenticated users)
 */
router.get("/", protect, complaintController.getAllComplaints);

/**
 * @route   GET /api/complaints/statistics
 * @desc    Get complaint statistics and analytics
 * @access  Private (Admin only)
 */
router.get(
  "/statistics",
  protect,
  restrictTo("admin"),
  complaintController.getStatistics
);

/**
 * @route   GET /api/complaints/:id
 * @desc    Get single complaint by ID
 * @access  Private (Complaint owner, assigned staff, or admin)
 */
router.get("/:id", protect, complaintController.getComplaintById);

/**
 * @route   PUT /api/complaints/:id/assign
 * @desc    Assign complaint to department and staff
 * @access  Private (Admin only)
 */
router.put(
  "/:id/assign",
  protect,
  restrictTo("admin"),
  complaintController.assignComplaint
);

/**
 * @route   PUT /api/complaints/:id/status
 * @desc    Update complaint status
 * @access  Private (Admin or assigned department staff)
 */
router.put(
  "/:id/status",
  protect,
  restrictTo("admin", "department_staff"),
  complaintController.updateComplaintStatus
);

/**
 * @route   POST /api/complaints/:id/upvote
 * @desc    Upvote or remove upvote from a complaint
 * @access  Private (All authenticated users)
 */
router.post("/:id/upvote", protect, complaintController.upvoteComplaint);

/**
 * @route   POST /api/complaints/:id/feedback
 * @desc    Submit feedback for resolved complaint
 * @access  Private (Complaint owner only)
 */
router.post(
  "/:id/feedback",
  protect,
  restrictTo("citizen"),
  complaintController.submitFeedback
);

/**
 * @route   DELETE /api/complaints/:id
 * @desc    Delete complaint (soft delete)
 * @access  Private (Admin only)
 */
router.delete(
  "/:id",
  protect,
  restrictTo("admin"),
  complaintController.deleteComplaint
);

module.exports = router;
