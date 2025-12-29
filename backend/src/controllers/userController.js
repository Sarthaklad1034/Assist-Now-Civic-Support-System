// backend/src/controllers/userController.js

const User = require("../models/User");
const Complaint = require("../models/Complaint");
const Department = require("../models/Department");
const logger = require("../utils/logger");
const { successResponse, errorResponse } = require("../utils/responseHandler");

/**
 * User Management Controller
 * Handles user profile, preferences, and management operations
 */

/**
 * @route   GET /api/users/check-role
 * @desc    Debug endpoint to check user role from token and database
 * @access  Private
 */
exports.checkMyRole = async (req, res) => {
  try {
    const userFromDB = await User.findById(req.user.id)
      .select("role email fullName department designation isActive")
      .populate("department", "name code");

    return successResponse(
      res,
      {
        fromToken: {
          id: req.user.id,
          role: req.user.role,
          email: req.user.email,
          department: req.user.department,
        },
        fromDatabase: userFromDB,
        match: userFromDB && req.user.role === userFromDB.role,
        warning:
          userFromDB && req.user.role !== userFromDB.role
            ? "⚠️ ROLE MISMATCH! Token role differs from database role. Please login again."
            : null,
      },
      "Role check complete"
    );
  } catch (error) {
    logger.error(`Check role error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   GET /api/users/profile
 * @desc    Get current user's complete profile
 * @access  Private
 */
exports.getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user.id)
      .populate("department", "name code contact")
      .populate({
        path: "complaints",
        match: { status: { $ne: "deleted" } }, // Optional: exclude deleted complaints
      });

    if (!user) {
      return errorResponse(res, "User not found", 404);
    }

    const safeUser = user.toSafeObject();

    return successResponse(res, { user: safeUser });
  } catch (error) {
    logger.error(`Get profile error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   PUT /api/users/profile
 * @desc    Update user profile
 * @access  Private
 */
exports.updateProfile = async (req, res) => {
  try {
    const { fullName, phoneNumber, address, profileImage } = req.body;

    const user = await User.findById(req.user.id);

    if (!user) {
      return errorResponse(res, "User not found", 404);
    }

    // Check if phone number is being changed and if it's already taken
    if (phoneNumber && phoneNumber !== user.phoneNumber) {
      const existingUser = await User.findOne({ phoneNumber });
      if (existingUser) {
        return errorResponse(res, "Phone number already in use", 400);
      }
      user.phoneNumber = phoneNumber;
    }

    // Update fields
    if (fullName) user.fullName = fullName;
    if (address) user.address = { ...user.address, ...address };
    if (profileImage) user.profileImage = profileImage;

    await user.save();

    const safeUser = user.toSafeObject();

    logger.info(`✅ Profile updated: ${user.email}`);

    return successResponse(
      res,
      { user: safeUser },
      "Profile updated successfully"
    );
  } catch (error) {
    logger.error(`Update profile error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   PUT /api/users/notification-preferences
 * @desc    Update notification preferences
 * @access  Private
 */
exports.updateNotificationPreferences = async (req, res) => {
  try {
    const { email, sms, push } = req.body;

    const user = await User.findById(req.user.id);

    if (!user) {
      return errorResponse(res, "User not found", 404);
    }

    // Update preferences
    if (typeof email === "boolean") user.notificationPreferences.email = email;
    if (typeof sms === "boolean") user.notificationPreferences.sms = sms;
    if (typeof push === "boolean") user.notificationPreferences.push = push;

    await user.save();

    logger.info(`🔔 Notification preferences updated: ${user.email}`);

    return successResponse(
      res,
      { preferences: user.notificationPreferences },
      "Preferences updated successfully"
    );
  } catch (error) {
    logger.error(`Update preferences error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   POST /api/users/fcm-token
 * @desc    Register/Update FCM token for push notifications
 * @access  Private
 */
exports.registerFCMToken = async (req, res) => {
  try {
    const { fcmToken, deviceType } = req.body;

    if (!fcmToken) {
      return errorResponse(res, "FCM token is required", 400);
    }

    const user = await User.findById(req.user.id);

    if (!user) {
      return errorResponse(res, "User not found", 404);
    }

    user.addFCMToken(fcmToken, deviceType || "android");
    await user.save();

    logger.info(`📱 FCM token registered: ${user.email}`);

    return successResponse(res, null, "FCM token registered successfully");
  } catch (error) {
    logger.error(`Register FCM token error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   DELETE /api/users/fcm-token
 * @desc    Remove FCM token
 * @access  Private
 */
exports.removeFCMToken = async (req, res) => {
  try {
    const { fcmToken } = req.body;

    if (!fcmToken) {
      return errorResponse(res, "FCM token is required", 400);
    }

    const user = await User.findById(req.user.id);

    if (!user) {
      return errorResponse(res, "User not found", 404);
    }

    user.removeFCMToken(fcmToken);
    await user.save();

    logger.info(`📱 FCM token removed: ${user.email}`);

    return successResponse(res, null, "FCM token removed successfully");
  } catch (error) {
    logger.error(`Remove FCM token error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   GET /api/users/my-complaints
 * @desc    Get all complaints by current user
 * @access  Private (Citizen)
 */
exports.getMyComplaints = async (req, res) => {
  try {
    const {
      status,
      category,
      page = 1,
      limit = 20,
      sortBy = "createdAt",
      order = "desc",
    } = req.query;

    // Build query
    const query = { citizen: req.user.id };

    if (status) query.status = status;
    if (category) query.category = category;

    // Pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const sortOrder = order === "asc" ? 1 : -1;

    // Execute query
    const complaints = await Complaint.find(query)
      .populate("department", "name code contact")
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
        citizen: req.user.id,
        status: {
          $in: ["submitted", "under_review", "assigned", "in_progress"],
        },
      }),
      resolved: await Complaint.countDocuments({
        citizen: req.user.id,
        status: "resolved",
      }),
      rejected: await Complaint.countDocuments({
        citizen: req.user.id,
        status: "rejected",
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
    logger.error(`Get my complaints error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   GET /api/users/assigned-complaints
 * @desc    Get complaints assigned to current staff member
 * @access  Private (Department Staff)
 */
exports.getAssignedComplaints = async (req, res) => {
  try {
    const {
      status,
      priority,
      page = 1,
      limit = 20,
      sortBy = "createdAt",
      order = "desc",
    } = req.query;

    // Build query
    const query = { assignedTo: req.user.id };

    if (status) query.status = status;
    if (priority) query.priority = priority;

    // Pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const sortOrder = order === "asc" ? 1 : -1;

    // Execute query
    const complaints = await Complaint.find(query)
      .populate("citizen", "fullName phoneNumber address")
      .populate("department", "name code")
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
      active: await Complaint.countDocuments({
        assignedTo: req.user.id,
        status: { $in: ["assigned", "in_progress"] },
      }),
      resolved: await Complaint.countDocuments({
        assignedTo: req.user.id,
        status: "resolved",
      }),
      overdue: await Complaint.countDocuments({
        assignedTo: req.user.id,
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
    logger.error(`Get assigned complaints error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   GET /api/users/statistics
 * @desc    Get user statistics
 * @access  Private
 */
exports.getUserStatistics = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);

    if (!user) {
      return errorResponse(res, "User not found", 404);
    }

    let statistics = { ...user.statistics };

    // For staff, get their work statistics
    if (req.user.role === "department_staff" || req.user.role === "admin") {
      const resolved = await Complaint.countDocuments({
        assignedTo: req.user.id,
        status: "resolved",
      });

      const pending = await Complaint.countDocuments({
        assignedTo: req.user.id,
        status: { $in: ["assigned", "in_progress"] },
      });

      const avgResolutionTime = await Complaint.aggregate([
        {
          $match: {
            assignedTo: req.user.id,
            status: "resolved",
          },
        },
        {
          $group: {
            _id: null,
            avgTime: {
              $avg: {
                $divide: [
                  { $subtract: ["$resolution.resolvedAt", "$createdAt"] },
                  3600000, // Convert to hours
                ],
              },
            },
          },
        },
      ]);

      statistics = {
        ...statistics,
        resolvedComplaints: resolved,
        pendingComplaints: pending,
        averageResolutionTime:
          (avgResolutionTime[0] && avgResolutionTime[0].avgTime) || 0,
      };
    }

    return successResponse(res, { statistics });
  } catch (error) {
    logger.error(`Get statistics error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   GET /api/users (Admin only)
 * @desc    Get all users with filters
 * @access  Private (Admin)
 */
exports.getAllUsers = async (req, res) => {
  try {
    const {
      role,
      department,
      isActive,
      page = 1,
      limit = 20,
      search,
    } = req.query;

    // Build query
    const query = {};

    if (role) query.role = role;
    if (department) query.department = department;
    if (typeof isActive === "boolean") query.isActive = isActive;

    // Search by name, email, or phone
    if (search) {
      query.$or = [
        { fullName: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
        { phoneNumber: { $regex: search, $options: "i" } },
      ];
    }

    // Pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Execute query
    const users = await User.find(query)
      .populate("department", "name code")
      .select("-password")
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip(skip);

    // Get total count
    const total = await User.countDocuments(query);

    return successResponse(res, {
      users,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    logger.error(`Get all users error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   GET /api/users/:id (Admin only)
 * @desc    Get user by ID
 * @access  Private (Admin)
 */
exports.getUserById = async (req, res) => {
  try {
    const { id } = req.params;

    const user = await User.findById(id)
      .populate("department", "name code contact")
      .select("-password");

    if (!user) {
      return errorResponse(res, "User not found", 404);
    }

    // Get user's complaints summary
    const complaintsSummary = await Complaint.aggregate([
      { $match: { citizen: user._id } },
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
        },
      },
    ]);

    return successResponse(res, {
      user,
      complaintsSummary,
    });
  } catch (error) {
    logger.error(`Get user by ID error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   PUT /api/users/:id/activate (Admin only)
 * @desc    Activate/Deactivate user
 * @access  Private (Admin)
 */
exports.toggleUserStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { isActive } = req.body;

    if (typeof isActive !== "boolean") {
      return errorResponse(res, "isActive must be a boolean value", 400);
    }

    const user = await User.findById(id);

    if (!user) {
      return errorResponse(res, "User not found", 404);
    }

    user.isActive = isActive;
    await user.save();

    logger.info(
      `${isActive ? "Activated" : "Deactivated"} user: ${user.email}`
    );

    return successResponse(
      res,
      { user: user.toSafeObject() },
      `User ${isActive ? "activated" : "deactivated"} successfully`
    );
  } catch (error) {
    logger.error(`Toggle user status error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   PUT /api/users/:id/role (Admin only)
 * @desc    Update user role
 * @access  Private (Admin)
 */
exports.updateUserRole = async (req, res) => {
  try {
    const { id } = req.params;
    const { role, department, designation } = req.body;

    if (!role) {
      return errorResponse(res, "Role is required", 400);
    }

    const validRoles = ["citizen", "department_staff", "admin"];
    if (!validRoles.includes(role)) {
      return errorResponse(res, "Invalid role", 400);
    }

    const user = await User.findById(id);

    if (!user) {
      return errorResponse(res, "User not found", 404);
    }

    // Update role
    user.role = role;

    // Update department and designation if staff/admin
    if (role === "department_staff" || role === "admin") {
      if (!department) {
        return errorResponse(
          res,
          "Department is required for staff/admin role",
          400
        );
      }

      // Verify department exists
      const dept = await Department.findById(department);
      if (!dept) {
        return errorResponse(res, "Department not found", 400);
      }

      user.department = department;
      user.designation = designation || "Staff";

      // Add user to department staff list
      dept.addStaff(user._id);
      await dept.save();
    } else {
      // Remove department if changing to citizen
      if (user.department) {
        const oldDept = await Department.findById(user.department);
        if (oldDept) {
          oldDept.removeStaff(user._id);
          await oldDept.save();
        }
      }
      user.department = undefined;
      user.designation = undefined;
    }

    await user.save();

    logger.info(`🔄 User role updated: ${user.email} -> ${role}`);

    return successResponse(
      res,
      { user: user.toSafeObject() },
      "User role updated successfully"
    );
  } catch (error) {
    logger.error(`Update user role error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   DELETE /api/users/:id (Admin only)
 * @desc    Delete user account
 * @access  Private (Admin)
 */
exports.deleteUser = async (req, res) => {
  try {
    const { id } = req.params;

    // Prevent self-deletion
    if (id === req.user.id) {
      return errorResponse(res, "You cannot delete your own account", 400);
    }

    const user = await User.findById(id);

    if (!user) {
      return errorResponse(res, "User not found", 404);
    }

    // Check if user has active complaints
    const activeComplaints = await Complaint.countDocuments({
      $or: [{ citizen: id }, { assignedTo: id }],
      status: { $in: ["submitted", "under_review", "assigned", "in_progress"] },
    });

    if (activeComplaints > 0) {
      return errorResponse(
        res,
        `Cannot delete user with ${activeComplaints} active complaints`,
        400
      );
    }

    // Remove from department if staff
    if (user.department) {
      const dept = await Department.findById(user.department);
      if (dept) {
        dept.removeStaff(user._id);
        await dept.save();
      }
    }

    await user.deleteOne();

    logger.info(`🗑️ User deleted: ${user.email}`);

    return successResponse(res, null, "User deleted successfully");
  } catch (error) {
    logger.error(`Delete user error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};
