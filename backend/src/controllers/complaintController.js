// backend/src/controllers/complaintController.js

const Complaint = require("../models/Complaint");
const User = require("../models/User");
const Department = require("../models/Department");
const aiRoutingService = require("../services/aiRoutingService");
const pushNotificationService = require("../services/pushNotificationService");
const emailService = require("../services/emailService");
const logger = require("../utils/logger");
const { successResponse, errorResponse } = require("../utils/responseHandler");

/**
 * Complaint Management Controller
 * Handles all complaint operations - submission, tracking, assignment, resolution
 */

/**
 * @route   POST /api/complaints
 * @desc    Submit a new complaint (citizen)
 * @access  Private (Citizen)
 */
exports.createComplaint = async (req, res) => {
  try {
    const {
      title,
      description,
      category,
      subCategory,
      location,
      priority,
      images,
      voiceNote,
    } = req.body;

    const citizenId = req.user.id;

    // Validate required fields
    if (!title || !description || !category || !location) {
      return errorResponse(
        res,
        "Title, description, category, and location are required",
        400
      );
    }

    // Create complaint data
    const complaintData = {
      citizen: citizenId,
      title,
      description,
      category,
      subCategory,
      priority: priority || "medium",
      location: {
        address: location.address,
        area: location.area,
        city: location.city,
        state: location.state,
        pincode: location.pincode,
        coordinates: {
          type: "Point",
          coordinates: [location.longitude, location.latitude],
        },
        landmark: location.landmark,
      },
      images: images || [],
      voiceNote: voiceNote || null,
      metadata: {
        deviceType: req.body.deviceType || "mobile",
        appVersion: req.body.appVersion,
        submissionMethod: "mobile",
        ipAddress: req.ip,
      },
    };

    // AI-powered routing
    try {
      const routing = await aiRoutingService.routeComplaint(complaintData);

      complaintData.department = routing.department._id;
      complaintData.aiRouting = {
        isAutoAssigned: routing.isAutoAssigned,
        confidence: routing.confidence,
        suggestedDepartments: routing.suggestedDepartments.map((sd) => ({
          department: sd.department._id,
          score: sd.score,
        })),
      };

      logger.info(
        `🤖 AI Routing: Complaint assigned to ${routing.department.name} (Confidence: ${routing.confidence}%)`
      );
    } catch (routingError) {
      logger.error(`AI Routing failed: ${routingError.message}`);
      // Continue without AI routing - manual assignment will be needed
    }

    // Create complaint
    const complaint = new Complaint(complaintData);
    await complaint.save();

    // Update department capacity
    if (complaint.department) {
      const department = await Department.findById(complaint.department);
      if (department) {
        department.incrementActiveComplaints();
        await department.save();
      }
    }

    // Update user statistics
    const user = await User.findById(citizenId);
    user.updateStatistics("increment", "totalComplaints");
    user.updateStatistics("increment", "pendingComplaints");
    await user.save();

    // Populate references
    await complaint.populate([
      { path: "citizen", select: "fullName email phoneNumber" },
      { path: "department", select: "name code contact" },
    ]);

    // Send confirmation email
    try {
      await emailService.sendComplaintConfirmation(user, complaint);
    } catch (emailError) {
      logger.error(`Confirmation email failed: ${emailError.message}`);
    }

    // Send push notification
    try {
      await pushNotificationService.sendToUser(citizenId, {
        type: "complaint_submitted",
        category: "complaint",
        priority: "medium",
        title: "Complaint Submitted Successfully",
        body: `Your complaint #${complaint.complaintId} has been registered and is under review.`,
        data: {
          complaintId: complaint._id.toString(),
          complaintNumber: complaint.complaintId,
        },
        channels: ["push", "in_app"],
      });
    } catch (notifError) {
      logger.error(`Push notification failed: ${notifError.message}`);
    }

    logger.info(`✅ New complaint created: ${complaint.complaintId}`);

    return successResponse(
      res,
      { complaint },
      "Complaint submitted successfully",
      201
    );
  } catch (error) {
    logger.error(`Create complaint error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   GET /api/complaints
 * @desc    Get all complaints (with filters and pagination)
 * @access  Private
 */
exports.getAllComplaints = async (req, res) => {
  try {
    const {
      status,
      category,
      priority,
      department,
      page = 1,
      limit = 20,
      sortBy = "createdAt",
      order = "desc",
    } = req.query;

    // Build query
    const query = {};

    // Role-based filtering
    if (req.user.role === "citizen") {
      query.citizen = req.user.id;
    } else if (req.user.role === "department_staff") {
      query.assignedTo = req.user.id;
    } else if (req.user.role === "admin" && req.user.department) {
      query.department = req.user.department;
    }

    // Apply filters
    if (status) query.status = status;
    if (category) query.category = category;
    if (priority) query.priority = priority;
    if (department) query.department = department;

    // Pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const sortOrder = order === "asc" ? 1 : -1;

    // Execute query
    const complaints = await Complaint.find(query)
      .populate("citizen", "fullName phoneNumber")
      .populate("department", "name code")
      .populate("assignedTo", "fullName designation")
      .sort({
        [sortBy]: sortOrder,
      })
      .limit(parseInt(limit))
      .skip(skip);

    // Get total count
    const total = await Complaint.countDocuments(query);

    return successResponse(res, {
      complaints,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    logger.error(`Get complaints error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   GET /api/complaints/:id
 * @desc    Get complaint by ID
 * @access  Private
 */
exports.getComplaintById = async (req, res) => {
  try {
    const { id } = req.params;

    const complaint = await Complaint.findById(id)
      .populate("citizen", "fullName email phoneNumber address")
      .populate("department", "name code contact address")
      .populate("assignedTo", "fullName designation phoneNumber email")
      .populate("assignedBy", "fullName")
      .populate("timeline.updatedBy", "fullName");

    if (!complaint) {
      return errorResponse(res, "Complaint not found", 404);
    }

    // Check access permissions
    const hasAccess =
      req.user.role === "admin" ||
      (complaint.citizen && complaint.citizen.toString() === req.user.id) ||
      (complaint.assignedTo &&
        complaint.assignedTo.toString() === req.user.id) ||
      (req.user.department &&
        complaint.department &&
        complaint.department._id &&
        complaint.department._id.toString() === req.user.department.toString());

    if (!hasAccess) {
      return errorResponse(res, "Access denied", 403);
    }

    return successResponse(res, { complaint });
  } catch (error) {
    logger.error(`Get complaint error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   PUT /api/complaints/:id/assign
 * @desc    Assign complaint to department staff
 * @access  Private (Admin only)
 */
exports.assignComplaint = async (req, res) => {
  try {
    const { id } = req.params;
    const { departmentId, staffId } = req.body;

    if (!departmentId || !staffId) {
      return errorResponse(res, "Department ID and Staff ID are required", 400);
    }

    const complaint = await Complaint.findById(id);

    if (!complaint) {
      return errorResponse(res, "Complaint not found", 404);
    }

    // Verify staff belongs to department
    const staff = await User.findOne({
      _id: staffId,
      department: departmentId,
      role: { $in: ["department_staff", "admin"] },
    });

    if (!staff) {
      return errorResponse(res, "Invalid staff or department", 400);
    }

    // Assign complaint
    complaint.assignComplaint(departmentId, staffId, req.user.id);

    await complaint.save();

    // Populate for response
    await complaint.populate([
      { path: "department", select: "name code" },
      { path: "assignedTo", select: "fullName email phoneNumber" },
    ]);

    // Send notification to assigned staff
    try {
      await pushNotificationService.sendToUser(staffId, {
        type: "complaint_assigned",
        category: "complaint",
        priority: "high",
        title: "New Complaint Assigned",
        body: `You have been assigned complaint #${complaint.complaintId}`,
        data: {
          complaintId: complaint._id.toString(),
          complaintNumber: complaint.complaintId,
        },
        channels: ["push", "in_app", "email"],
      });
    } catch (notifError) {
      logger.error(`Assignment notification failed: ${notifError.message}`);
    }

    // Notify citizen
    try {
      await pushNotificationService.sendComplaintStatusUpdate(
        complaint.citizen.toString(),
        complaint,
        "assigned"
      );
    } catch (notifError) {
      logger.error(`Citizen notification failed: ${notifError.message}`);
    }

    logger.info(
      `✅ Complaint ${complaint.complaintId} assigned to ${staff.fullName}`
    );

    return successResponse(
      res,
      { complaint },
      "Complaint assigned successfully"
    );
  } catch (error) {
    logger.error(`Assign complaint error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   PUT /api/complaints/:id/status
 * @desc    Update complaint status
 * @access  Private (Admin/Staff)
 */
exports.updateComplaintStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, remarks, attachments } = req.body;

    if (!status) {
      return errorResponse(res, "Status is required", 400);
    }

    const complaint = await Complaint.findById(id);

    if (!complaint) {
      return errorResponse(res, "Complaint not found", 404);
    }

    // Check permission
    const canUpdate =
      req.user.role === "admin" ||
      (complaint.assignedTo && complaint.assignedTo.toString() === req.user.id);

    if (!canUpdate) {
      return errorResponse(res, "Access denied", 403);
    }

    // Update status
    complaint.updateStatus(status, req.user.id, remarks);

    // Add attachments if provided
    if (attachments && attachments.length > 0) {
      const latestTimeline = complaint.timeline[complaint.timeline.length - 1];
      latestTimeline.attachments = attachments;
    }

    await complaint.save();

    // Update department statistics if resolved/rejected
    if (status === "resolved") {
      const department = await Department.findById(complaint.department);
      if (department) {
        const resolutionTime = complaint.resolutionTime;
        const withinSLA = complaint.resolvedWithinSLA;
        department.updateOnResolution(resolutionTime, withinSLA);
        await department.save();
      }

      // Update citizen statistics
      const citizen = await User.findById(complaint.citizen);
      citizen.updateStatistics("increment", "resolvedComplaints");
      citizen.updateStatistics("decrement", "pendingComplaints");
      await citizen.save();

      // Send feedback request after 24 hours
      setTimeout(async () => {
        try {
          await pushNotificationService.sendFeedbackRequest(
            complaint.citizen.toString(),
            complaint
          );
        } catch (err) {
          logger.error(`Feedback request failed: ${err.message}`);
        }
      }, 24 * 60 * 60 * 1000); // 24 hours
    }

    if (status === "rejected") {
      const department = await Department.findById(complaint.department);
      if (department) {
        department.updateOnRejection();
        await department.save();
      }

      // Update citizen statistics
      const citizen = await User.findById(complaint.citizen);
      citizen.updateStatistics("increment", "rejectedComplaints");
      citizen.updateStatistics("decrement", "pendingComplaints");
      await citizen.save();
    }

    // Send notification to citizen
    try {
      await pushNotificationService.sendComplaintStatusUpdate(
        complaint.citizen.toString(),
        complaint,
        status
      );
    } catch (notifError) {
      logger.error(`Status notification failed: ${notifError.message}`);
    }

    await complaint.populate([
      { path: "citizen", select: "fullName phoneNumber" },
      { path: "department", select: "name code" },
      { path: "assignedTo", select: "fullName" },
    ]);

    logger.info(
      `✅ Complaint ${complaint.complaintId} status updated to: ${status}`
    );

    return successResponse(
      res,
      { complaint },
      "Complaint status updated successfully"
    );
  } catch (error) {
    logger.error(`Update status error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   POST /api/complaints/:id/upvote
 * @desc    Upvote a complaint (citizen)
 * @access  Private
 */
exports.upvoteComplaint = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const complaint = await Complaint.findById(id);

    if (!complaint) {
      return errorResponse(res, "Complaint not found", 404);
    }

    if (!complaint.isPublic) {
      return errorResponse(res, "Cannot upvote private complaints", 400);
    }

    // Check if already upvoted
    const hasUpvoted = complaint.upvotedBy.includes(userId);

    if (hasUpvoted) {
      complaint.removeUpvote(userId);
    } else {
      complaint.addUpvote(userId);
    }

    await complaint.save();

    logger.info(
      `${hasUpvoted ? "Removed upvote" : "Upvoted"} complaint: ${
        complaint.complaintId
      }`
    );

    return successResponse(
      res,
      {
        upvotes: complaint.upvotes,
        hasUpvoted: !hasUpvoted,
      },
      hasUpvoted ? "Upvote removed" : "Complaint upvoted"
    );
  } catch (error) {
    logger.error(`Upvote error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   POST /api/complaints/:id/feedback
 * @desc    Submit feedback for resolved complaint
 * @access  Private (Citizen)
 */
exports.submitFeedback = async (req, res) => {
  try {
    const { id } = req.params;
    const { rating, comment } = req.body;

    if (!rating || rating < 1 || rating > 5) {
      return errorResponse(res, "Rating must be between 1 and 5", 400);
    }

    const complaint = await Complaint.findById(id);

    if (!complaint) {
      return errorResponse(res, "Complaint not found", 404);
    }

    // Check if user is the complaint owner
    if (complaint.citizen.toString() !== req.user.id) {
      return errorResponse(res, "Access denied", 403);
    }

    // Submit feedback
    complaint.submitFeedback(rating, comment);
    await complaint.save();

    logger.info(
      `⭐ Feedback submitted for complaint: ${complaint.complaintId}`
    );

    return successResponse(
      res,
      { complaint },
      "Feedback submitted successfully"
    );
  } catch (error) {
    logger.error(`Submit feedback error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   GET /api/complaints/nearby
 * @desc    Get nearby complaints (geospatial query)
 * @access  Private
 */
exports.getNearbyComplaints = async (req, res) => {
  try {
    const { longitude, latitude, maxDistance = 5000 } = req.query;

    if (!longitude || !latitude) {
      return errorResponse(res, "Longitude and latitude are required", 400);
    }

    const complaints = await Complaint.getNearbyComplaints(
      parseFloat(longitude),
      parseFloat(latitude),
      parseInt(maxDistance)
    );

    return successResponse(res, { complaints, count: complaints.length });
  } catch (error) {
    logger.error(`Nearby complaints error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   GET /api/complaints/statistics
 * @desc    Get complaint statistics
 * @access  Private (Admin)
 */
exports.getStatistics = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    const start = startDate
      ? new Date(startDate)
      : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const end = endDate ? new Date(endDate) : new Date();

    const stats = await Complaint.getStatistics(start, end);

    // Get additional metrics
    const totalComplaints = await Complaint.countDocuments({
      createdAt: { $gte: start, $lte: end },
    });

    const overdueComplaints = await Complaint.getOverdueComplaints();

    return successResponse(res, {
      statistics: stats,
      totalComplaints,
      overdueCount: overdueComplaints.length,
      period: { startDate: start, endDate: end },
    });
  } catch (error) {
    logger.error(`Statistics error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};

/**
 * @route   DELETE /api/complaints/:id
 * @desc    Delete complaint (soft delete)
 * @access  Private (Admin only)
 */
exports.deleteComplaint = async (req, res) => {
  try {
    const { id } = req.params;

    const complaint = await Complaint.findByIdAndUpdate(
      id,
      { status: "closed" },
      { new: true }
    );

    if (!complaint) {
      return errorResponse(res, "Complaint not found", 404);
    }

    logger.info(`🗑️ Complaint deleted: ${complaint.complaintId}`);

    return successResponse(res, null, "Complaint deleted successfully");
  } catch (error) {
    logger.error(`Delete complaint error: ${error.message}`);
    return errorResponse(res, error.message, 500);
  }
};
