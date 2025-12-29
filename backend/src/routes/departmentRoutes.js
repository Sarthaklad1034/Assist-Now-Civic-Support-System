// backend/src/routes/departmentRoutes.js

const express = require("express");
const router = express.Router();
const departmentController = require("../controllers/departmentController");
const { protect, restrictTo } = require("../middleware/authMiddleware");
const { validateDepartment } = require("../middleware/validationMiddleware");

/**
 * Department Routes
 * All department management endpoints
 */

// ============================================
// PUBLIC ROUTES
// ============================================

/**
 * @route   GET /api/departments
 * @desc    Get all departments with filters
 * @access  Public
 */
router.get("/", departmentController.getAllDepartments);

/**
 * @route   GET /api/departments/active
 * @desc    Get all active departments
 * @access  Public
 */
router.get("/active", departmentController.getActiveDepartments);

/**
 * @route   GET /api/departments/category/:category
 * @desc    Get departments by category
 * @access  Public
 */
router.get(
  "/category/:category",
  departmentController.getDepartmentsByCategory
);

/**
 * @route   GET /api/departments/leaderboard
 * @desc    Get department performance leaderboard
 * @access  Public
 */
router.get("/leaderboard", departmentController.getDepartmentLeaderboard);

/**
 * @route   GET /api/departments/:id
 * @desc    Get department by ID with details
 * @access  Public
 */
router.get("/:id", departmentController.getDepartmentById);

/**
 * @route   GET /api/departments/:id/staff
 * @desc    Get all staff members of a department
 * @access  Public
 */
router.get("/:id/staff", departmentController.getDepartmentStaff);

// ============================================
// PROTECTED ROUTES (Authentication Required)
// ============================================

/**
 * @route   GET /api/departments/:id/complaints
 * @desc    Get all complaints for a department
 * @access  Private (Department staff, Admin)
 */
router.get(
  "/:id/complaints",
  protect,
  restrictTo("admin", "department_staff"),
  departmentController.getDepartmentComplaints
);

/**
 * @route   GET /api/departments/:id/statistics
 * @desc    Get department performance statistics
 * @access  Private (Department staff, Admin)
 */
router.get(
  "/:id/statistics",
  protect,
  restrictTo("admin", "department_staff"),
  departmentController.getDepartmentStatistics
);

// ============================================
// ADMIN ONLY ROUTES
// ============================================

/**
 * @route   POST /api/departments
 * @desc    Create a new department
 * @access  Private (Admin only)
 */
router.post(
  "/",
  protect,
  restrictTo("admin"),
  validateDepartment.create, // ✅ ADD THIS
  departmentController.createDepartment
);

/**
 * @route   GET /api/departments/with-capacity
 * @desc    Get departments with available capacity
 * @access  Private (Admin only)
 */
router.get(
  "/with-capacity",
  protect,
  restrictTo("admin"),
  departmentController.getDepartmentsWithCapacity
);

/**
 * @route   PUT /api/departments/:id
 * @desc    Update department details
 * @access  Private (Admin only)
 */
router.put(
  "/:id",
  protect,
  restrictTo("admin"),
  validateDepartment.update, // ✅ ADD THIS
  departmentController.updateDepartment
);

/**
 * @route   PUT /api/departments/:id/toggle-status
 * @desc    Toggle department active/available status
 * @access  Private (Admin only)
 */
router.put(
  "/:id/toggle-status",
  protect,
  restrictTo("admin"),
  departmentController.toggleDepartmentStatus
);

/**
 * @route   PUT /api/departments/:id/sla
 * @desc    Update department SLA configuration
 * @access  Private (Admin only)
 */
router.put(
  "/:id/sla",
  protect,
  restrictTo("admin"),
  departmentController.updateDepartmentSLA
);

/**
 * @route   PUT /api/departments/:id/working-hours
 * @desc    Update department working hours
 * @access  Private (Admin only)
 */
router.put(
  "/:id/working-hours",
  protect,
  restrictTo("admin"),
  departmentController.updateWorkingHours
);

/**
 * @route   POST /api/departments/:id/staff
 * @desc    Add staff member to department
 * @access  Private (Admin only)
 */
router.post(
  "/:id/staff",
  protect,
  restrictTo("admin"),
  validateDepartment.addStaff, // ✅ ADD THIS
  departmentController.addStaffToDepartment
);

/**
 * @route   DELETE /api/departments/:id/staff/:userId
 * @desc    Remove staff member from department
 * @access  Private (Admin only)
 */
router.delete(
  "/:id/staff/:userId",
  protect,
  restrictTo("admin"),
  departmentController.removeStaffFromDepartment
);

/**
 * @route   DELETE /api/departments/:id
 * @desc    Delete department (soft delete - deactivate)
 * @access  Private (Admin only)
 */
router.delete(
  "/:id",
  protect,
  restrictTo("admin"),
  validateDepartment.delete, // ✅ ADD THIS
  departmentController.deleteDepartment
);

module.exports = router;
