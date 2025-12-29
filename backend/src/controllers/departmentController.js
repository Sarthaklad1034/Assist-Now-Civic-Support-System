// backend/src/controllers/departmentController.js

const Department = require("../models/Department");
const User = require("../models/User");
const Complaint = require("../models/Complaint");
const logger = require("../utils/logger");
const { successResponse, errorResponse } = require("../utils/responseHandler");

/**
 * Department Management Controller
 * Handles department CRUD operations, staff management, and performance tracking
 */

/**
 * @route   POST /api/departments
 * @desc    Create a new department
 * @access  Private (Admin only)
 */
exports.createDepartment = async (req, res) => {
  try {
    const {
      name,
      code,
      description,
      categories,
      contact,
      address,
      head,
      capacity,
      sla,
      workingHours,
    } = req.body;

    // Check if department already exists
    const existingDept = await Department.findOne({
      $or: [{ name }, { code }],
    });

    if (existingDept) {
      if (existingDept.name === name) {
        return errorResponse(res, "Department name already exists", 400);
      }
      if (existingDept.code === code) {
        return errorResponse(res, "Department code already exists", 400);
      }
    }

    // Create new department
    const department = await Department.create({
      name,
      code,
      description,
      categories,
      contact,
      address,
      head,
      capacity,
      sla,
      workingHours,
      isActive: true,
      isAvailable: true,
    });

    logger.info(`✅ New department created: ${name} (${code})`);

    return successResponse(
      res,
      { department },
      "Department created successfully",
      201
    );
  } catch (error) {
    logger.error(`Create department error: ${error.message}`);
    return errorResponse(
      res,
      error.message || "Failed to create department",
      500
    );
  }
};

/**
 * @route   GET /api/departments
 * @desc    Get all departments (with filters)
 * @access  Public
 */
exports.getAllDepartments = async (req, res) => {
  try {
    const {
      category,
      isActive,
      isAvailable,
      page = 1,
      limit = 20,
      sortBy = "name",
      order = "asc",
      search,
    } = req.query;

    // Build query
    const query = {};

    if (category) query.categories = category;
    if (typeof isActive !== "undefined") query.isActive = isActive === "true";
    if (typeof isAvailable !== "undefined")
      query.isAvailable = isAvailable === "true";

    // Search by name or code
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: "i" } },
        { code: { $regex: search, $options: "i" } },
      ];
    }

    // Pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const sortOrder = order === "asc" ? 1 : -1;

    // Execute query
    const departments = await Department.find(query)
      .populate("staff", "fullName email designation")
      .sort({
        [sortBy]: sortOrder,
      })
      .limit(parseInt(limit))
      .skip(skip);

    // Get total count
    const total = await Department.countDocuments(query);

    return successResponse(res, {
      departments,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    logger.error(`Get departments error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   GET /api/departments/active
 * @desc    Get all active departments
 * @access  Public
 */
exports.getActiveDepartments = async (req, res) => {
  try {
    const departments = await Department.getActiveDepartments();

    return successResponse(res, { departments, count: departments.length });
  } catch (error) {
    logger.error(`Get active departments error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   GET /api/departments/:id
 * @desc    Get department by ID
 * @access  Public
 */
exports.getDepartmentById = async (req, res) => {
  try {
    const { id } = req.params;

    const department = await Department.findById(id).populate(
      "staff",
      "fullName email phoneNumber designation"
    );

    if (!department) {
      return errorResponse(res, "Department not found", 404);
    }

    // Get recent complaints handled by this department
    const recentComplaints = await Complaint.find({
      department: id,
    })
      .populate("citizen", "fullName")
      .sort({ createdAt: -1 })
      .limit(10)
      .select("complaintId title status priority createdAt");

    return successResponse(res, {
      department,
      recentComplaints,
      metrics: {
        capacityUtilization: department.capacityUtilization,
        resolutionRate: department.resolutionRate,
        isAtCapacity: department.isAtCapacity,
        isOpenNow: department.isOpenNow(),
      },
    });
  } catch (error) {
    logger.error(`Get department error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   PUT /api/departments/:id
 * @desc    Update department
 * @access  Private (Admin only)
 */
exports.updateDepartment = async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;

    // Don't allow updating certain fields directly
    delete updateData.statistics;
    delete updateData.staff;
    delete updateData.routingScore;

    const department = await Department.findByIdAndUpdate(
      id,
      { $set: updateData },
      { new: true, runValidators: true }
    );

    if (!department) {
      return errorResponse(res, "Department not found", 404);
    }

    logger.info(`✅ Department updated: ${department.name}`);

    return successResponse(
      res,
      { department },
      "Department updated successfully"
    );
  } catch (error) {
    logger.error(`Update department error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   DELETE /api/departments/:id
 * @desc    Delete department (soft delete - deactivate)
 * @access  Private (Admin only)
 */
exports.deleteDepartment = async (req, res) => {
  try {
    const { id } = req.params;

    const department = await Department.findById(id);

    if (!department) {
      return errorResponse(res, "Department not found", 404);
    }

    // Check if department has active complaints
    const activeComplaints = await Complaint.countDocuments({
      department: id,
      status: { $in: ["submitted", "under_review", "assigned", "in_progress"] },
    });

    if (activeComplaints > 0) {
      return errorResponse(
        res,
        `Cannot delete department with ${activeComplaints} active complaints`,
        400
      );
    }

    // Soft delete - deactivate instead of removing
    department.isActive = false;
    department.isAvailable = false;
    await department.save();

    logger.info(`🗑️ Department deactivated: ${department.name}`);

    return successResponse(res, null, "Department deactivated successfully");
  } catch (error) {
    logger.error(`Delete department error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   PUT /api/departments/:id/toggle-status
 * @desc    Toggle department active status
 * @access  Private (Admin only)
 */
exports.toggleDepartmentStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { isActive, isAvailable } = req.body;

    const department = await Department.findById(id);

    if (!department) {
      return errorResponse(res, "Department not found", 404);
    }

    if (typeof isActive === "boolean") {
      department.isActive = isActive;
    }

    if (typeof isAvailable === "boolean") {
      department.isAvailable = isAvailable;
    }

    await department.save();

    logger.info(
      `🔄 Department status updated: ${department.name} - Active: ${department.isActive}, Available: ${department.isAvailable}`
    );

    return successResponse(
      res,
      { department },
      "Department status updated successfully"
    );
  } catch (error) {
    logger.error(`Toggle department status error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   POST /api/departments/:id/staff
 * @desc    Add staff member to department
 * @access  Private (Admin only)
 */
exports.addStaffToDepartment = async (req, res) => {
  try {
    const { id } = req.params;
    const { userId, designation } = req.body;

    if (!userId) {
      return errorResponse(res, "User ID is required", 400);
    }

    const department = await Department.findById(id);

    if (!department) {
      return errorResponse(res, "Department not found", 404);
    }

    // Verify user exists and has appropriate role
    const user = await User.findById(userId);

    if (!user) {
      return errorResponse(res, "User not found", 404);
    }

    if (user.role === "citizen") {
      return errorResponse(
        res,
        "Cannot add citizen to department. User must be staff or admin.",
        400
      );
    }

    // Add staff to department
    department.addStaff(userId);
    await department.save();

    // Update user's department and designation
    user.department = id;
    if (designation) {
      user.designation = designation;
    }
    await user.save();

    await department.populate("staff", "fullName email designation");

    logger.info(
      `👤 Staff added to department: ${user.fullName} → ${department.name}`
    );

    return successResponse(
      res,
      { department },
      "Staff member added successfully"
    );
  } catch (error) {
    logger.error(`Add staff error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   DELETE /api/departments/:id/staff/:userId
 * @desc    Remove staff member from department
 * @access  Private (Admin only)
 */
exports.removeStaffFromDepartment = async (req, res) => {
  try {
    const { id, userId } = req.params;

    const department = await Department.findById(id);

    if (!department) {
      return errorResponse(res, "Department not found", 404);
    }

    // Check if user has active assigned complaints
    const activeComplaints = await Complaint.countDocuments({
      assignedTo: userId,
      status: { $in: ["assigned", "in_progress"] },
    });

    if (activeComplaints > 0) {
      return errorResponse(
        res,
        `Cannot remove staff with ${activeComplaints} active assigned complaints`,
        400
      );
    }

    // Remove staff from department
    department.removeStaff(userId);
    await department.save();

    // Update user
    const user = await User.findById(userId);
    if (user) {
      user.department = undefined;
      user.designation = undefined;
      await user.save();
    }

    logger.info(
      `👤 Staff removed from department: ${userId} from ${department.name}`
    );

    return successResponse(
      res,
      { department },
      "Staff member removed successfully"
    );
  } catch (error) {
    logger.error(`Remove staff error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   GET /api/departments/:id/staff
 * @desc    Get all staff members of a department
 * @access  Public
 */
exports.getDepartmentStaff = async (req, res) => {
  try {
    const { id } = req.params;

    const staff = await User.getDepartmentStaff(id);

    return successResponse(res, { staff, count: staff.length });
  } catch (error) {
    logger.error(`Get department staff error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   GET /api/departments/:id/complaints
 * @desc    Get all complaints for a department
 * @access  Private
 */
exports.getDepartmentComplaints = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      status,
      priority,
      page = 1,
      limit = 20,
      sortBy = "createdAt",
      order = "desc",
    } = req.query;

    // Build query
    const query = { department: id };

    if (status) query.status = status;
    if (priority) query.priority = priority;

    // Pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const sortOrder = order === "asc" ? 1 : -1;

    // Execute query
    const complaints = await Complaint.find(query)
      .populate("citizen", "fullName phoneNumber")
      .populate("assignedTo", "fullName designation")
      .sort({
        [sortBy]: sortOrder,
      })
      .limit(parseInt(limit))
      .skip(skip);

    // Get total count
    const total = await Complaint.countDocuments(query);

    // Get statistics
    const statistics = {
      total,
      pending: await Complaint.countDocuments({
        department: id,
        status: {
          $in: ["submitted", "under_review", "assigned", "in_progress"],
        },
      }),
      resolved: await Complaint.countDocuments({
        department: id,
        status: "resolved",
      }),
      overdue: await Complaint.countDocuments({
        department: id,
        "sla.isOverdue": true,
        status: { $in: ["assigned", "in_progress"] },
      }),
    };

    return successResponse(res, {
      complaints,
      statistics,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    logger.error(`Get department complaints error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   GET /api/departments/:id/statistics
 * @desc    Get department performance statistics
 * @access  Private
 */
exports.getDepartmentStatistics = async (req, res) => {
  try {
    const { id } = req.params;
    const { startDate, endDate } = req.query;

    const department = await Department.findById(id);

    if (!department) {
      return errorResponse(res, "Department not found", 404);
    }

    // Date range
    const start = startDate
      ? new Date(startDate)
      : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000); // Last 30 days
    const end = endDate ? new Date(endDate) : new Date();

    // Get performance stats
    const performanceStats = await Department.getPerformanceStats(
      id,
      start,
      end
    );

    // Get current metrics
    const currentMetrics = {
      capacityUtilization: department.capacityUtilization,
      resolutionRate: department.resolutionRate,
      currentActiveComplaints: department.capacity.currentActiveComplaints,
      maxActiveComplaints: department.capacity.maxActiveComplaints,
      isAtCapacity: department.isAtCapacity,
      averageResolutionTime: department.statistics.averageResolutionTime,
      slaCompliance: department.statistics.slaCompliance,
    };

    // Get trend data (complaints by day)
    const trendData = await Complaint.aggregate([
      {
        $match: {
          department: department._id,
          createdAt: { $gte: start, $lte: end },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: { format: "%Y-%m-%d", date: "$createdAt" },
          },
          count: { $sum: 1 },
          resolved: {
            $sum: { $cond: [{ $eq: ["$status", "resolved"] }, 1, 0] },
          },
        },
      },
      {
        $sort: { _id: 1 },
      },
    ]);

    // Category-wise distribution
    const categoryDistribution = await Complaint.aggregate([
      {
        $match: {
          department: department._id,
          createdAt: { $gte: start, $lte: end },
        },
      },
      {
        $group: {
          _id: "$category",
          count: { $sum: 1 },
          resolved: {
            $sum: { $cond: [{ $eq: ["$status", "resolved"] }, 1, 0] },
          },
        },
      },
      {
        $sort: { count: -1 },
      },
    ]);

    return successResponse(res, {
      department: {
        id: department._id,
        name: department.name,
        code: department.code,
      },
      currentMetrics,
      performanceStats,
      trendData,
      categoryDistribution,
      period: { startDate: start, endDate: end },
    });
  } catch (error) {
    logger.error(`Get department statistics error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   GET /api/departments/category/:category
 * @desc    Get departments by category
 * @access  Public
 */
exports.getDepartmentsByCategory = async (req, res) => {
  try {
    const { category } = req.params;

    const departments = await Department.getDepartmentsByCategory(category);

    return successResponse(res, {
      departments,
      count: departments.length,
      category,
    });
  } catch (error) {
    logger.error(`Get departments by category error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   GET /api/departments/with-capacity
 * @desc    Get departments with available capacity
 * @access  Private (Admin)
 */
exports.getDepartmentsWithCapacity = async (req, res) => {
  try {
    const departments = await Department.getDepartmentsWithCapacity();

    const departmentsWithMetrics = departments.map((dept) => ({
      ...dept.toObject(),
      capacityUtilization: dept.capacityUtilization,
      availableCapacity:
        dept.capacity.maxActiveComplaints -
        dept.capacity.currentActiveComplaints,
    }));

    return successResponse(res, {
      departments: departmentsWithMetrics,
      count: departmentsWithMetrics.length,
    });
  } catch (error) {
    logger.error(`Get departments with capacity error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   PUT /api/departments/:id/sla
 * @desc    Update department SLA configuration
 * @access  Private (Admin only)
 */
exports.updateDepartmentSLA = async (req, res) => {
  try {
    const { id } = req.params;
    const { defaultResolutionTime, categorySpecificSLA } = req.body;

    const department = await Department.findById(id);

    if (!department) {
      return errorResponse(res, "Department not found", 404);
    }

    if (defaultResolutionTime) {
      department.sla.defaultResolutionTime = defaultResolutionTime;
    }

    if (categorySpecificSLA) {
      department.sla.categorySpecificSLA = categorySpecificSLA;
    }

    await department.save();

    logger.info(`⏱️ SLA updated for department: ${department.name}`);

    return successResponse(
      res,
      { department },
      "SLA configuration updated successfully"
    );
  } catch (error) {
    logger.error(`Update SLA error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   PUT /api/departments/:id/working-hours
 * @desc    Update department working hours
 * @access  Private (Admin only)
 */
exports.updateWorkingHours = async (req, res) => {
  try {
    const { id } = req.params;
    const { workingHours } = req.body;

    if (!workingHours) {
      return errorResponse(res, "Working hours data is required", 400);
    }

    const department = await Department.findById(id);

    if (!department) {
      return errorResponse(res, "Department not found", 404);
    }

    department.workingHours = { ...department.workingHours, ...workingHours };
    await department.save();

    logger.info(`🕒 Working hours updated for department: ${department.name}`);

    return successResponse(
      res,
      { department },
      "Working hours updated successfully"
    );
  } catch (error) {
    logger.error(`Update working hours error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   GET /api/departments/leaderboard
 * @desc    Get department performance leaderboard
 * @access  Public
 */
exports.getDepartmentLeaderboard = async (req, res) => {
  try {
    const { sortBy = "resolutionRate", limit = 10 } = req.query;

    let sortField;
    switch (sortBy) {
      case "resolutionRate":
        sortField = { "statistics.resolvedComplaints": -1 };
        break;
      case "slaCompliance":
        sortField = { "statistics.slaCompliance": -1 };
        break;
      case "avgResolutionTime":
        sortField = { "statistics.averageResolutionTime": 1 };
        break;
      default:
        sortField = { "statistics.resolvedComplaints": -1 };
    }

    const departments = await Department.find({ isActive: true })
      .select("name code statistics")
      .sort(sortField)
      .limit(parseInt(limit));

    const leaderboard = departments.map((dept, index) => ({
      rank: index + 1,
      department: {
        id: dept._id,
        name: dept.name,
        code: dept.code,
      },
      statistics: dept.statistics,
      resolutionRate: dept.resolutionRate,
    }));

    return successResponse(res, { leaderboard, sortedBy: sortBy });
  } catch (error) {
    logger.error(`Get leaderboard error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};
