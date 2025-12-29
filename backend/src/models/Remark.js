// backend/src/models/Remark.js

const mongoose = require("mongoose");

/**
 * Remark Model Schema
 * Handles citizen remarks and ratings for resolved complaints
 */

const remarkSchema = new mongoose.Schema(
  {
    // Reference to Complaint
    complaint: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Complaint",
      required: [true, "Complaint reference is required"],
      index: true,
    },

    // Reference to Citizen
    citizen: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Citizen reference is required"],
      index: true,
    },

    // Reference to Department
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Department",
      required: [true, "Department reference is required"],
      index: true,
    },

    // Reference to Staff who resolved
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    // Overall Rating (1-5 stars)
    overallRating: {
      type: Number,
      required: [true, "Overall rating is required"],
      min: [1, "Rating must be at least 1"],
      max: [5, "Rating cannot exceed 5"],
      validate: {
        validator: Number.isInteger,
        message: "Rating must be an integer",
      },
    },

    // Detailed Ratings
    detailedRatings: {
      responseTime: {
        type: Number,
        min: 1,
        max: 5,
        validate: {
          validator: Number.isInteger,
          message: "Response time rating must be an integer",
        },
      },
      workQuality: {
        type: Number,
        min: 1,
        max: 5,
        validate: {
          validator: Number.isInteger,
          message: "Work quality rating must be an integer",
        },
      },
      staffBehavior: {
        type: Number,
        min: 1,
        max: 5,
        validate: {
          validator: Number.isInteger,
          message: "Staff behavior rating must be an integer",
        },
      },
      communication: {
        type: Number,
        min: 1,
        max: 5,
        validate: {
          validator: Number.isInteger,
          message: "Communication rating must be an integer",
        },
      },
    },

    // Written Remark
    comment: {
      type: String,
      trim: true,
      maxlength: [1000, "Comment cannot exceed 1000 characters"],
    },

    // Tags for categorizing remarks
    tags: [
      {
        type: String,
        enum: [
          "excellent_service",
          "timely_resolution",
          "poor_quality",
          "delayed_response",
          "rude_staff",
          "professional",
          "needs_improvement",
          "satisfied",
          "dissatisfied",
        ],
      },
    ],

    // Sentiment Analysis (can be populated by AI later)
    sentiment: {
      type: String,
      enum: ["positive", "neutral", "negative"],
      index: true,
    },

    sentimentScore: {
      type: Number,
      min: -1,
      max: 1,
    },

    // Would Recommend
    wouldRecommend: {
      type: Boolean,
      default: null,
    },

    // Images (if citizen wants to share additional proof)
    images: [
      {
        url: {
          type: String,
          required: true,
        },
        publicId: {
          type: String,
          required: true,
        },
        description: String,
        uploadedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],

    // Remark Status
    status: {
      type: String,
      enum: ["pending_review", "reviewed", "acknowledged", "acted_upon"],
      default: "pending_review",
      index: true,
    },

    // Admin Response
    adminResponse: {
      respondedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
      responseText: {
        type: String,
        trim: true,
        maxlength: [500, "Response cannot exceed 500 characters"],
      },
      respondedAt: Date,
    },

    // Visibility
    isPublic: {
      type: Boolean,
      default: true,
    },

    isAnonymous: {
      type: Boolean,
      default: false,
    },

    // Helpfulness (other users can mark remark as helpful)
    helpfulCount: {
      type: Number,
      default: 0,
      min: 0,
    },

    helpfulBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],

    // Reporting (if remark contains inappropriate content)
    reportedBy: [
      {
        user: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },
        reason: String,
        reportedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],

    isReported: {
      type: Boolean,
      default: false,
    },

    // Verification (verified purchase/complaint resolution)
    isVerified: {
      type: Boolean,
      default: true,
    },

    // Metadata
    metadata: {
      deviceType: String,
      appVersion: String,
      submissionMethod: {
        type: String,
        enum: ["mobile", "web", "api"],
        default: "mobile",
      },
      ipAddress: String,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// ============================================
// INDEXES for Performance
// ============================================
remarkSchema.index({ complaint: 1 }, { unique: true }); // One remark per complaint
remarkSchema.index({ citizen: 1, createdAt: -1 });
remarkSchema.index({ department: 1, overallRating: -1 });
remarkSchema.index({ resolvedBy: 1 });
remarkSchema.index({ sentiment: 1 });
remarkSchema.index({ status: 1, isPublic: 1 });
remarkSchema.index({ createdAt: -1 });
remarkSchema.index({ overallRating: -1, helpfulCount: -1 });

// ============================================
// VIRTUAL PROPERTIES
// ============================================

// Calculate average of detailed ratings
remarkSchema.virtual("averageDetailedRating").get(function () {
  if (!this.detailedRatings) return null;

  const ratings = [
    this.detailedRatings.responseTime,
    this.detailedRatings.workQuality,
    this.detailedRatings.staffBehavior,
    this.detailedRatings.communication,
  ].filter((r) => r !== undefined && r !== null);

  if (ratings.length === 0) return null;

  const sum = ratings.reduce((acc, r) => acc + r, 0);
  return (sum / ratings.length).toFixed(2);
});

// Check if remark is positive
remarkSchema.virtual("isPositive").get(function () {
  return this.overallRating >= 4;
});

// Check if remark needs attention
remarkSchema.virtual("needsAttention").get(function () {
  return this.overallRating <= 2 || this.sentiment === "negative";
});

// ============================================
// MIDDLEWARE
// ============================================

// Auto-calculate sentiment based on rating
remarkSchema.pre("save", function (next) {
  if (this.isModified("overallRating") && !this.sentiment) {
    if (this.overallRating >= 4) {
      this.sentiment = "positive";
      this.sentimentScore = 0.7;
    } else if (this.overallRating === 3) {
      this.sentiment = "neutral";
      this.sentimentScore = 0;
    } else {
      this.sentiment = "negative";
      this.sentimentScore = -0.7;
    }
  }
  next();
});

// Update department statistics on remark save
remarkSchema.post("save", async function () {
  try {
    const Department = mongoose.model("Department");
    const department = await Department.findById(this.department);

    if (department) {
      // This will be handled by analytics service in production
      // For now, we just mark it for processing
      console.log(`New remark received for department: ${department.name}`);
    }
  } catch (error) {
    console.error("Error updating department stats:", error);
  }
});

// ============================================
// INSTANCE METHODS
// ============================================

/**
 * Add admin response to remark
 * @param {String} adminId - Admin user ID
 * @param {String} responseText - Response message
 */
remarkSchema.methods.addAdminResponse = function (adminId, responseText) {
  this.adminResponse = {
    respondedBy: adminId,
    responseText,
    respondedAt: new Date(),
  };
  this.status = "acknowledged";
};

/**
 * Mark remark as helpful
 * @param {String} userId - User ID marking as helpful
 */
remarkSchema.methods.markAsHelpful = function (userId) {
  if (!this.helpfulBy.includes(userId)) {
    this.helpfulBy.push(userId);
    this.helpfulCount += 1;
  }
};

/**
 * Remove helpful mark
 * @param {String} userId - User ID removing helpful mark
 */
remarkSchema.methods.removeHelpful = function (userId) {
  const index = this.helpfulBy.indexOf(userId);
  if (index > -1) {
    this.helpfulBy.splice(index, 1);
    this.helpfulCount = Math.max(0, this.helpfulCount - 1);
  }
};

/**
 * Report remark as inappropriate
 * @param {String} userId - User ID reporting
 * @param {String} reason - Reason for reporting
 */
remarkSchema.methods.reportRemark = function (userId, reason) {
  this.reportedBy.push({
    user: userId,
    reason,
    reportedAt: new Date(),
  });
  this.isReported = true;
};

/**
 * Update remark status
 * @param {String} newStatus - New status
 */
remarkSchema.methods.updateStatus = function (newStatus) {
  this.status = newStatus;
};

/**
 * Get safe remark object for public display
 * @returns {Object} - Safe remark object
 */
remarkSchema.methods.toPublicObject = function () {
  const remarkObject = this.toObject();

  if (this.isAnonymous) {
    delete remarkObject.citizen;
  }

  // Remove sensitive fields
  delete remarkObject.metadata;
  delete remarkObject.reportedBy;
  delete remarkObject.__v;

  return remarkObject;
};

// ============================================
// STATIC METHODS
// ============================================

/**
 * Get remark statistics for a department
 * @param {String} departmentId - Department ID
 * @param {Date} startDate - Start date
 * @param {Date} endDate - End date
 * @returns {Promise<Object>} - Remark statistics
 */
remarkSchema.statics.getDepartmentStats = async function (
  departmentId,
  startDate,
  endDate
) {
  const stats = await this.aggregate([
    {
      $match: {
        department: mongoose.Types.ObjectId(departmentId),
        createdAt: { $gte: startDate, $lte: endDate },
      },
    },
    {
      $group: {
        _id: null,
        totalRemarks: { $sum: 1 },
        averageRating: { $avg: "$overallRating" },
        positiveCount: {
          $sum: { $cond: [{ $gte: ["$overallRating", 4] }, 1, 0] },
        },
        neutralCount: {
          $sum: { $cond: [{ $eq: ["$overallRating", 3] }, 1, 0] },
        },
        negativeCount: {
          $sum: { $cond: [{ $lte: ["$overallRating", 2] }, 1, 0] },
        },
        averageResponseTime: {
          $avg: "$detailedRatings.responseTime",
        },
        averageWorkQuality: {
          $avg: "$detailedRatings.workQuality",
        },
        averageStaffBehavior: {
          $avg: "$detailedRatings.staffBehavior",
        },
        averageCommunication: {
          $avg: "$detailedRatings.communication",
        },
      },
    },
  ]);

  return stats.length > 0 ? stats[0] : null;
};

/**
 * Get remarks by rating range
 * @param {Number} minRating - Minimum rating
 * @param {Number} maxRating - Maximum rating
 * @param {Object} options - Query options
 * @returns {Promise<Array>} - Array of remarks
 */
remarkSchema.statics.getByRatingRange = async function (
  minRating,
  maxRating,
  options = {}
) {
  const { limit = 20, skip = 0, sort = { createdAt: -1 } } = options;

  return await this.find({
    overallRating: { $gte: minRating, $lte: maxRating },
    isPublic: true,
  })
    .populate("citizen", "fullName profileImage")
    .populate("department", "name code")
    .populate("complaint", "complaintId title category")
    .sort(sort)
    .limit(limit)
    .skip(skip);
};

/**
 * Get top-rated remarks (highly helpful)
 * @param {Number} limit - Number of results
 * @returns {Promise<Array>} - Array of remarks
 */
remarkSchema.statics.getTopRated = async function (limit = 10) {
  return await this.find({
    isPublic: true,
    overallRating: { $gte: 4 },
  })
    .sort({ helpfulCount: -1, overallRating: -1, createdAt: -1 })
    .limit(limit)
    .populate("citizen", "fullName")
    .populate("department", "name");
};

/**
 * Get remarks needing attention (low ratings)
 * @param {Number} threshold - Rating threshold (default 2)
 * @returns {Promise<Array>} - Array of remarks needing attention
 */
remarkSchema.statics.getNeedingAttention = async function (threshold = 2) {
  return await this.find({
    overallRating: { $lte: threshold },
    status: { $in: ["pending_review", "reviewed"] },
  })
    .populate("citizen", "fullName email phoneNumber")
    .populate("department", "name contact")
    .populate("complaint", "complaintId title")
    .sort({ createdAt: -1 });
};

/**
 * Get remarks for a specific staff member
 * @param {String} staffId - Staff user ID
 * @returns {Promise<Array>} - Array of remarks
 */
remarkSchema.statics.getStaffRemarks = async function (staffId) {
  return await this.find({
    resolvedBy: staffId,
  })
    .populate("complaint", "complaintId title category")
    .sort({ createdAt: -1 });
};

/**
 * Calculate average rating for department
 * @param {String} departmentId - Department ID
 * @returns {Promise<Number>} - Average rating
 */
remarkSchema.statics.getAverageRating = async function (departmentId) {
  const result = await this.aggregate([
    {
      $match: {
        department: mongoose.Types.ObjectId(departmentId),
      },
    },
    {
      $group: {
        _id: null,
        averageRating: { $avg: "$overallRating" },
      },
    },
  ]);

  return result.length > 0 ? result[0].averageRating : 0;
};

/**
 * Get sentiment distribution for department
 * @param {String} departmentId - Department ID
 * @returns {Promise<Object>} - Sentiment distribution
 */
remarkSchema.statics.getSentimentDistribution = async function (departmentId) {
  const result = await this.aggregate([
    {
      $match: {
        department: mongoose.Types.ObjectId(departmentId),
      },
    },
    {
      $group: {
        _id: "$sentiment",
        count: { $sum: 1 },
      },
    },
  ]);

  const distribution = {
    positive: 0,
    neutral: 0,
    negative: 0,
  };

  result.forEach((item) => {
    if (item._id) {
      distribution[item._id] = item.count;
    }
  });

  return distribution;
};

// ============================================
// MODEL EXPORT
// ============================================

const Remark = mongoose.model("Remark", remarkSchema);

module.exports = Remark;
