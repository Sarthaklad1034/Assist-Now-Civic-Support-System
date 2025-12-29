// backend/src/models/Department.js

const mongoose = require("mongoose");

/**
 * Department Model Schema
 * Manages government departments handling complaints
 */

const departmentSchema = new mongoose.Schema(
  {
    // Department Identification
    name: {
      type: String,
      required: [true, "Department name is required"],
      unique: true,
      trim: true,
      minlength: [3, "Department name must be at least 3 characters"],
      maxlength: [100, "Department name cannot exceed 100 characters"],
      index: true,
    },

    code: {
      type: String,
      required: [true, "Department code is required"],
      unique: true,
      uppercase: true,
      trim: true,
      match: [
        /^[A-Z0-9]{2,10}$/,
        "Department code must be 2-10 uppercase alphanumeric characters",
      ],
      index: true,
    },

    description: {
      type: String,
      trim: true,
      maxlength: [500, "Description cannot exceed 500 characters"],
    },

    // Categories handled by this department
    categories: [
      {
        type: String,
        enum: [
          "Roads & Infrastructure",
          "Water Supply",
          "Electricity",
          "Garbage & Sanitation",
          "Street Lights",
          "Drainage & Sewage",
          "Public Transport",
          "Parks & Recreation",
          "Noise Pollution",
          "Air Pollution",
          "Building & Construction",
          "Traffic & Parking",
          "Health & Hygiene",
          "Education",
          "Others",
        ],
      },
    ],

    // Contact Information
    contact: {
      email: {
        type: String,
        lowercase: true,
        trim: true,
        match: [
          /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
          "Please provide a valid email address",
        ],
      },
      phone: {
        type: String,
        trim: true,
        match: [/^[6-9]\d{9}$/, "Please provide a valid 10-digit phone number"],
      },
      alternatePhone: {
        type: String,
        trim: true,
        match: [/^[6-9]\d{9}$/, "Please provide a valid 10-digit phone number"],
      },
      tollFree: {
        type: String,
        trim: true,
      },
    },

    // Office Address
    address: {
      building: { type: String, trim: true },
      street: { type: String, trim: true },
      area: { type: String, trim: true },
      city: { type: String, trim: true },
      state: { type: String, trim: true },
      pincode: {
        type: String,
        trim: true,
        match: [/^\d{6}$/, "Please provide a valid 6-digit pincode"],
      },
    },

    // Department Head
    head: {
      name: {
        type: String,
        trim: true,
      },
      designation: {
        type: String,
        trim: true,
      },
      email: {
        type: String,
        lowercase: true,
        trim: true,
      },
      phone: {
        type: String,
        trim: true,
      },
    },

    // Staff and Capacity
    staff: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],

    capacity: {
      maxActiveComplaints: {
        type: Number,
        default: 50,
        min: [1, "Capacity must be at least 1"],
      },
      currentActiveComplaints: {
        type: Number,
        default: 0,
        min: 0,
      },
    },

    // SLA Configuration
    sla: {
      defaultResolutionTime: {
        type: Number, // in hours
        default: 72,
        min: [1, "SLA must be at least 1 hour"],
      },
      categorySpecificSLA: [
        {
          category: String,
          resolutionTime: Number, // in hours
        },
      ],
    },

    // Working Hours
    workingHours: {
      monday: {
        isOpen: { type: Boolean, default: true },
        openTime: { type: String, default: "09:00" },
        closeTime: { type: String, default: "18:00" },
      },
      tuesday: {
        isOpen: { type: Boolean, default: true },
        openTime: { type: String, default: "09:00" },
        closeTime: { type: String, default: "18:00" },
      },
      wednesday: {
        isOpen: { type: Boolean, default: true },
        openTime: { type: String, default: "09:00" },
        closeTime: { type: String, default: "18:00" },
      },
      thursday: {
        isOpen: { type: Boolean, default: true },
        openTime: { type: String, default: "09:00" },
        closeTime: { type: String, default: "18:00" },
      },
      friday: {
        isOpen: { type: Boolean, default: true },
        openTime: { type: String, default: "09:00" },
        closeTime: { type: String, default: "18:00" },
      },
      saturday: {
        isOpen: { type: Boolean, default: true },
        openTime: { type: String, default: "09:00" },
        closeTime: { type: String, default: "14:00" },
      },
      sunday: {
        isOpen: { type: Boolean, default: false },
        openTime: { type: String, default: "00:00" },
        closeTime: { type: String, default: "00:00" },
      },
    },

    // Status and Activity
    isActive: {
      type: Boolean,
      default: true,
    },

    isAvailable: {
      type: Boolean,
      default: true,
    },

    // Statistics
    statistics: {
      totalComplaints: { type: Number, default: 0 },
      resolvedComplaints: { type: Number, default: 0 },
      pendingComplaints: { type: Number, default: 0 },
      rejectedComplaints: { type: Number, default: 0 },
      averageResolutionTime: { type: Number, default: 0 }, // in hours
      slaCompliance: { type: Number, default: 0 }, // percentage
    },

    // Priority Score (for auto-routing)
    routingScore: {
      type: Number,
      default: 50,
      min: 0,
      max: 100,
    },

    // Metadata
    metadata: {
      establishedYear: Number,
      website: String,
      socialMedia: {
        facebook: String,
        twitter: String,
      },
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
departmentSchema.index({ name: 1, code: 1 });
departmentSchema.index({ categories: 1 });
departmentSchema.index({ isActive: 1, isAvailable: 1 });
departmentSchema.index({ "capacity.currentActiveComplaints": 1 });

// ============================================
// VIRTUAL PROPERTIES
// ============================================

// Calculate capacity utilization percentage
departmentSchema.virtual("capacityUtilization").get(function () {
  if (this.capacity.maxActiveComplaints === 0) return 0;
  return (
    (this.capacity.currentActiveComplaints /
      this.capacity.maxActiveComplaints) *
    100
  ).toFixed(2);
});

// Check if department is at full capacity
departmentSchema.virtual("isAtCapacity").get(function () {
  return (
    this.capacity.currentActiveComplaints >= this.capacity.maxActiveComplaints
  );
});

// Get resolution rate
departmentSchema.virtual("resolutionRate").get(function () {
  if (this.statistics.totalComplaints === 0) return 0;
  return (
    (this.statistics.resolvedComplaints / this.statistics.totalComplaints) *
    100
  ).toFixed(2);
});

// Virtual for complaints
departmentSchema.virtual("complaints", {
  ref: "Complaint",
  localField: "_id",
  foreignField: "department",
});

// Virtual for full address
departmentSchema.virtual("fullAddress").get(function () {
  if (!this.address || !this.address.city) return null;
  const { building, street, area, city, state, pincode } = this.address;
  return `${
    building ? building + ", " : ""
  }${street ? street + ", " : ""}${area ? area + ", " : ""}${city}, ${state} - ${pincode}`;
});

// ============================================
// MIDDLEWARE
// ============================================

// Update statistics before saving
departmentSchema.pre("save", function (next) {
  // Recalculate SLA compliance if needed
  if (this.statistics.totalComplaints > 0) {
    // This will be updated by background jobs in practice
    // For now, keep existing value
  }
});

// ============================================
// INSTANCE METHODS
// ============================================

/**
 * Check if department can handle a new complaint
 * @returns {Boolean} - True if can accept new complaints
 */
departmentSchema.methods.canAcceptComplaint = function () {
  return this.isActive && this.isAvailable && !this.isAtCapacity;
};

/**
 * Increment active complaint count
 */
departmentSchema.methods.incrementActiveComplaints = function () {
  this.capacity.currentActiveComplaints += 1;
  this.statistics.totalComplaints += 1;
  this.statistics.pendingComplaints += 1;
};

/**
 * Decrement active complaint count
 */
departmentSchema.methods.decrementActiveComplaints = function () {
  this.capacity.currentActiveComplaints = Math.max(
    0,
    this.capacity.currentActiveComplaints - 1
  );
  this.statistics.pendingComplaints = Math.max(
    0,
    this.statistics.pendingComplaints - 1
  );
};

/**
 * Update statistics when complaint is resolved
 * @param {Number} resolutionTimeHours - Time taken to resolve in hours
 * @param {Boolean} withinSLA - Whether resolved within SLA
 */
departmentSchema.methods.updateOnResolution = function (
  resolutionTimeHours,
  withinSLA
) {
  this.statistics.resolvedComplaints += 1;
  this.decrementActiveComplaints();

  // Update average resolution time
  const totalResolved = this.statistics.resolvedComplaints;
  const currentAvg = this.statistics.averageResolutionTime;
  this.statistics.averageResolutionTime =
    (currentAvg * (totalResolved - 1) + resolutionTimeHours) / totalResolved;

  // Update SLA compliance
  if (withinSLA) {
    const compliantCount = Math.round(
      (this.statistics.slaCompliance / 100) * (totalResolved - 1) + 1
    );
    this.statistics.slaCompliance = (compliantCount / totalResolved) * 100;
  } else {
    const compliantCount = Math.round(
      (this.statistics.slaCompliance / 100) * (totalResolved - 1)
    );
    this.statistics.slaCompliance = (compliantCount / totalResolved) * 100;
  }
};

/**
 * Update statistics when complaint is rejected
 */
departmentSchema.methods.updateOnRejection = function () {
  this.statistics.rejectedComplaints += 1;
  this.decrementActiveComplaints();
};

/**
 * Get SLA for specific category
 * @param {String} category - Complaint category
 * @returns {Number} - SLA in hours
 */
departmentSchema.methods.getSLAForCategory = function (category) {
  const categorySLA = this.sla.categorySpecificSLA.find(
    (item) => item.category === category
  );
  return categorySLA
    ? categorySLA.resolutionTime
    : this.sla.defaultResolutionTime;
};

/**
 * Check if department is open now
 * @returns {Boolean} - True if currently open
 */
departmentSchema.methods.isOpenNow = function () {
  const now = new Date();
  const dayName = [
    "sunday",
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
  ][now.getDay()];

  const daySchedule = this.workingHours[dayName];
  if (!daySchedule || !daySchedule.isOpen) return false;

  const currentTime = `${String(now.getHours()).padStart(2, "0")}:${String(
    now.getMinutes()
  ).padStart(2, "0")}`;
  return (
    currentTime >= daySchedule.openTime && currentTime <= daySchedule.closeTime
  );
};

/**
 * Add staff member to department
 * @param {String} userId - User ID to add
 */
departmentSchema.methods.addStaff = function (userId) {
  if (!this.staff.includes(userId)) {
    this.staff.push(userId);
  }
};

/**
 * Remove staff member from department
 * @param {String} userId - User ID to remove
 */
departmentSchema.methods.removeStaff = function (userId) {
  this.staff = this.staff.filter((id) => id.toString() !== userId.toString());
};

// ============================================
// STATIC METHODS
// ============================================

/**
 * Get active departments
 * @returns {Promise<Array>} - Array of active departments
 */
departmentSchema.statics.getActiveDepartments = async function () {
  return await this.find({ isActive: true, isAvailable: true }).sort({
    name: 1,
  });
};

/**
 * Get departments by category
 * @param {String} category - Complaint category
 * @returns {Promise<Array>} - Array of departments handling this category
 */
departmentSchema.statics.getDepartmentsByCategory = async function (category) {
  return await this.find({
    categories: category,
    isActive: true,
    isAvailable: true,
  }).sort({ routingScore: -1 });
};

/**
 * Get department with least load (for load balancing)
 * @param {String} category - Complaint category
 * @returns {Promise<Department>} - Department with least load
 */
departmentSchema.statics.getLeastLoadedDepartment = async function (category) {
  const departments = await this.find({
    categories: category,
    isActive: true,
    isAvailable: true,
    "capacity.currentActiveComplaints": {
      $lt: (this.capacity && this.capacity.maxActiveComplaints) || 50,
    },
  }).sort({ "capacity.currentActiveComplaints": 1 });

  return departments.length > 0 ? departments[0] : null;
};

/**
 * Get departments with capacity
 * @returns {Promise<Array>} - Array of departments with available capacity
 */
departmentSchema.statics.getDepartmentsWithCapacity = async function () {
  return await this.find({
    isActive: true,
    isAvailable: true,
    $expr: {
      $lt: [
        "$capacity.currentActiveComplaints",
        "$capacity.maxActiveComplaints",
      ],
    },
  });
};

/**
 * Get department performance statistics
 * @param {String} departmentId - Department ID
 * @param {Date} startDate - Start date for statistics
 * @param {Date} endDate - End date for statistics
 * @returns {Promise<Object>} - Performance statistics
 */
departmentSchema.statics.getPerformanceStats = async function (
  departmentId,
  startDate,
  endDate
) {
  const Complaint = mongoose.model("Complaint");

  const stats = await Complaint.aggregate([
    {
      $match: {
        department: mongoose.Types.ObjectId(departmentId),
        createdAt: { $gte: startDate, $lte: endDate },
      },
    },
    {
      $group: {
        _id: "$status",
        count: { $sum: 1 },
        avgResolutionTime: {
          $avg: {
            $cond: [
              { $eq: ["$status", "resolved"] },
              {
                $divide: [
                  { $subtract: ["$resolution.resolvedAt", "$createdAt"] },
                  3600000, // Convert to hours
                ],
              },
              null,
            ],
          },
        },
      },
    },
  ]);

  return stats;
};

// ============================================
// MODEL EXPORT
// ============================================

const Department = mongoose.model("Department", departmentSchema);

module.exports = Department;
