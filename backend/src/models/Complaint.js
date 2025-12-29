// backend/src/models/Complaint.js

const mongoose = require("mongoose");

/**
 * Complaint Model Schema
 * Handles civic issue reporting and tracking workflow
 */

const complaintSchema = new mongoose.Schema({
    // Unique Complaint ID
    complaintId: {
        type: String,
        unique: true,
    },

    // Citizen Information
    citizen: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: [true, "Citizen reference is required"],
        index: true,
    },

    // Complaint Details
    title: {
        type: String,
        required: [true, "Complaint title is required"],
        trim: true,
        minlength: [5, "Title must be at least 5 characters"],
        maxlength: [200, "Title cannot exceed 200 characters"],
    },

    description: {
        type: String,
        required: [true, "Complaint description is required"],
        trim: true,
        minlength: [10, "Description must be at least 10 characters"],
        maxlength: [2000, "Description cannot exceed 2000 characters"],
    },

    category: {
        type: String,
        required: [true, "Complaint category is required"],
        enum: {
            values: [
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
            message: "{VALUE} is not a valid category",
        },
        index: true,
    },

    subCategory: {
        type: String,
        trim: true,
    },

    priority: {
        type: String,
        enum: {
            values: ["low", "medium", "high", "critical"],
            message: "{VALUE} is not a valid priority level",
        },
        default: "medium",
        index: true,
    },

    // Location Information
    location: {
        address: {
            type: String,
            required: [true, "Location address is required"],
            trim: true,
        },
        area: { type: String, trim: true },
        city: { type: String, trim: true },
        state: { type: String, trim: true },
        pincode: {
            type: String,
            trim: true,
            match: [/^\d{6}$/, "Please provide a valid 6-digit pincode"],
        },
        coordinates: {
            type: {
                type: String,
                enum: ["Point"],
                default: "Point",
            },
            coordinates: {
                type: [Number], // [longitude, latitude]
                required: [true, "Coordinates are required"],
                validate: {
                    validator: function(coords) {
                        return (
                            coords.length === 2 &&
                            coords[0] >= -180 &&
                            coords[0] <= 180 &&
                            coords[1] >= -90 &&
                            coords[1] <= 90
                        );
                    },
                    message: "Invalid coordinates format",
                },
            },
        },
        landmark: { type: String, trim: true },
    },

    // Media Evidence
    images: [{
        url: {
            type: String,
            required: true,
        },
        publicId: {
            type: String,
            required: true,
        },
        uploadedAt: {
            type: Date,
            default: Date.now,
        },
    }, ],

    voiceNote: {
        url: { type: String },
        publicId: { type: String },
        duration: { type: Number }, // in seconds
    },

    // Status and Workflow
    status: {
        type: String,
        enum: {
            values: [
                "submitted",
                "under_review",
                "assigned",
                "in_progress",
                "resolved",
                "rejected",
                "closed",
            ],
            message: "{VALUE} is not a valid status",
        },
        default: "submitted",
        index: true,
    },

    // Department Assignment
    department: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Department",
        index: true,
    },

    assignedTo: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
    },

    assignedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
    },

    assignedAt: Date,

    // AI Routing (Auto-assignment by AI)
    aiRouting: {
        isAutoAssigned: { type: Boolean, default: false },
        confidence: { type: Number, min: 0, max: 100 },
        suggestedDepartments: [{
            department: {
                type: mongoose.Schema.Types.ObjectId,
                ref: "Department",
            },
            score: { type: Number },
        }, ],
    },

    // Timeline and SLA
    timeline: [{
        status: {
            type: String,
            required: true,
        },
        timestamp: {
            type: Date,
            default: Date.now,
        },
        updatedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
        },
        remarks: String,
        attachments: [{
            url: String,
            publicId: String,
        }, ],
    }, ],

    sla: {
        expectedResolutionTime: {
            type: Date,
        },
        actualResolutionTime: Date,
        isOverdue: {
            type: Boolean,
            default: false,
        },
        breachedAt: Date,
    },

    // Resolution Details
    resolution: {
        description: String,
        resolvedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
        },
        resolvedAt: Date,
        beforeImages: [{
            url: String,
            publicId: String,
        }, ],
        afterImages: [{
            url: String,
            publicId: String,
        }, ],
        remarks: String,
    },

    // Rejection Details
    rejection: {
        reason: String,
        rejectedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
        },
        rejectedAt: Date,
        remarks: String,
    },

    // Citizen Feedback
    feedback: {
        rating: {
            type: Number,
            min: 1,
            max: 5,
        },
        comment: String,
        submittedAt: Date,
    },

    // Visibility and Engagement
    isPublic: {
        type: Boolean,
        default: true,
    },

    upvotes: {
        type: Number,
        default: 0,
    },

    upvotedBy: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
    }, ],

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
}, {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
});

// ============================================
// INDEXES for Performance
// ============================================
complaintSchema.index({ citizen: 1, status: 1 });
complaintSchema.index({ department: 1, status: 1 });
complaintSchema.index({ category: 1, status: 1 });
complaintSchema.index({ "location.coordinates": "2dsphere" }); // Geospatial index
complaintSchema.index({ createdAt: -1 });
complaintSchema.index({ "sla.expectedResolutionTime": 1 });
complaintSchema.index({ status: 1, priority: 1 });

// ============================================
// VIRTUAL PROPERTIES
// ============================================

// Calculate time taken to resolve
complaintSchema.virtual("resolutionTime").get(function() {
    if (this.resolution && this.resolution.resolvedAt) {
        const timeDiff = this.resolution.resolvedAt - this.createdAt;
        return Math.floor(timeDiff / (1000 * 60 * 60)); // Hours
    }
    return null;
});

// Check if complaint is pending
complaintSchema.virtual("isPending").get(function() {
    return ["submitted", "under_review", "assigned", "in_progress"].includes(
        this.status
    );
});

// Check if resolved within SLA
complaintSchema.virtual("resolvedWithinSLA").get(function() {
    if (this.resolution && this.resolution.resolvedAt) {
        return this.resolution.resolvedAt <= this.sla.expectedResolutionTime;
    }
    return null;
});

// ============================================
// MIDDLEWARE - FIXED VERSION
// ============================================

// Auto-generate complaint ID and SLA before saving
complaintSchema.pre("save", async function(next) {
    try {
        // Only run on new documents
        if (this.isNew) {
            // Generate complaint ID if not exists
            if (!this.complaintId) {
                const date = new Date();
                const year = date.getFullYear().toString().slice(-2);
                const month = String(date.getMonth() + 1).padStart(2, "0");

                // Get count of complaints created today
                const startOfDay = new Date();
                startOfDay.setHours(0, 0, 0, 0);

                const count = await mongoose
                    .model("Complaint")
                    .countDocuments({ createdAt: { $gte: startOfDay } });

                // Format: CR-2512-0001, CR-2512-0002, etc.
                this.complaintId = `CR-${year}${month}-${String(count + 1).padStart(
          4,
          "0"
        )}`;
            }

            // Calculate expected resolution time based on priority
            if (!this.sla || !this.sla.expectedResolutionTime) {
                const slaHours = {
                    critical: 24,
                    high: 48,
                    medium: 72,
                    low: 120,
                };

                const hours = slaHours[this.priority] || 72;

                // Initialize sla object if it doesn't exist
                if (!this.sla) {
                    this.sla = {};
                }

                this.sla.expectedResolutionTime = new Date(
                    Date.now() + hours * 60 * 60 * 1000
                );
            }
        }

        // Check if SLA is breached (for both new and existing documents)
        if (this.sla && this.sla.expectedResolutionTime) {
            const isPending = [
                "submitted",
                "under_review",
                "assigned",
                "in_progress",
            ].includes(this.status);

            if (isPending && Date.now() > this.sla.expectedResolutionTime) {
                this.sla.isOverdue = true;
                if (!this.sla.breachedAt) {
                    this.sla.breachedAt = new Date();
                }
            }
        }
    } catch (error) {
        next(error);
    }
});

// Add timeline entry on status change
complaintSchema.pre("save", function(next) {
    try {
        if (this.isModified("status") && !this.isNew) {
            this.timeline.push({
                status: this.status,
                timestamp: new Date(),
                updatedBy: this.assignedBy || this.assignedTo,
            });
        }
    } catch (error) {
        next(error);
    }
});

// ============================================
// INSTANCE METHODS
// ============================================

/**
 * Update complaint status
 * @param {String} newStatus - New status
 * @param {String} userId - User making the update
 * @param {String} remarks - Optional remarks
 */
complaintSchema.methods.updateStatus = function(newStatus, userId, remarks) {
    this.status = newStatus;
    this.timeline.push({
        status: newStatus,
        timestamp: new Date(),
        updatedBy: userId,
        remarks: remarks || null,
    });

    // Update resolution details if resolved
    if (newStatus === "resolved") {
        this.resolution = {
            ...this.resolution,
            resolvedAt: new Date(),
            resolvedBy: userId,
        };
        this.sla.actualResolutionTime = new Date();
    }

    // Update rejection details if rejected
    if (newStatus === "rejected") {
        this.rejection = {
            ...this.rejection,
            rejectedAt: new Date(),
            rejectedBy: userId,
            reason: remarks,
        };
    }
};

/**
 * Assign complaint to department and staff
 * @param {String} departmentId - Department ID
 * @param {String} staffId - Staff user ID
 * @param {String} assignedById - Admin/system ID
 */
complaintSchema.methods.assignComplaint = function(
    departmentId,
    staffId,
    assignedById
) {
    this.department = departmentId;
    this.assignedTo = staffId;
    this.assignedBy = assignedById;
    this.assignedAt = new Date();
    this.status = "assigned";

    this.timeline.push({
        status: "assigned",
        timestamp: new Date(),
        updatedBy: assignedById,
        remarks: `Assigned to department`,
    });
};

/**
 * Add upvote to complaint
 * @param {String} userId - User ID upvoting
 */
complaintSchema.methods.addUpvote = function(userId) {
    if (!this.upvotedBy.includes(userId)) {
        this.upvotedBy.push(userId);
        this.upvotes += 1;
    }
};

/**
 * Remove upvote from complaint
 * @param {String} userId - User ID removing upvote
 */
complaintSchema.methods.removeUpvote = function(userId) {
    const index = this.upvotedBy.indexOf(userId);
    if (index > -1) {
        this.upvotedBy.splice(index, 1);
        this.upvotes = Math.max(0, this.upvotes - 1);
    }
};

/**
 * Submit feedback for resolved complaint
 * @param {Number} rating - Rating (1-5)
 * @param {String} comment - Feedback comment
 */
complaintSchema.methods.submitFeedback = function(rating, comment) {
    if (this.status !== "resolved" && this.status !== "closed") {
        throw new Error("Feedback can only be submitted for resolved complaints");
    }

    this.feedback = {
        rating,
        comment: comment || "",
        submittedAt: new Date(),
    };

    this.status = "closed";
};

// ============================================
// STATIC METHODS
// ============================================

/**
 * Get complaints by status
 * @param {String} status - Complaint status
 * @param {Object} options - Query options
 * @returns {Promise<Array>} - Array of complaints
 */
complaintSchema.statics.getByStatus = async function(status, options = {}) {
    const { limit = 20, skip = 0, sort = { createdAt: -1 } } = options;

    return await this.find({ status })
        .populate("citizen", "fullName email phoneNumber")
        .populate("department", "name code")
        .populate("assignedTo", "fullName email designation")
        .sort(sort)
        .limit(limit)
        .skip(skip);
};

/**
 * Get complaints by department
 * @param {String} departmentId - Department ID
 * @returns {Promise<Array>} - Array of complaints
 */
complaintSchema.statics.getByDepartment = async function(departmentId) {
    return await this.find({ department: departmentId })
        .populate("citizen", "fullName phoneNumber")
        .sort({ createdAt: -1 });
};

/**
 * Get nearby complaints using geospatial query
 * @param {Number} longitude - Longitude
 * @param {Number} latitude - Latitude
 * @param {Number} maxDistance - Maximum distance in meters
 * @returns {Promise<Array>} - Array of nearby complaints
 */
complaintSchema.statics.getNearbyComplaints = async function(
    longitude,
    latitude,
    maxDistance = 5000
) {
    return await this.find({
            "location.coordinates": {
                $near: {
                    $geometry: {
                        type: "Point",
                        coordinates: [longitude, latitude],
                    },
                    $maxDistance: maxDistance,
                },
            },
            isPublic: true,
            status: { $ne: "rejected" },
        })
        .populate("citizen", "fullName")
        .limit(20);
};

/**
 * Get overdue complaints (SLA breached)
 * @returns {Promise<Array>} - Array of overdue complaints
 */
complaintSchema.statics.getOverdueComplaints = async function() {
    return await this.find({
            "sla.isOverdue": true,
            status: { $in: ["assigned", "in_progress"] },
        })
        .populate("department", "name")
        .populate("assignedTo", "fullName")
        .sort({ "sla.expectedResolutionTime": 1 });
};

/**
 * Get complaint statistics by date range
 * @param {Date} startDate - Start date
 * @param {Date} endDate - End date
 * @returns {Promise<Object>} - Statistics object
 */
complaintSchema.statics.getStatistics = async function(startDate, endDate) {
    const stats = await this.aggregate([{
            $match: {
                createdAt: { $gte: startDate, $lte: endDate },
            },
        },
        {
            $group: {
                _id: "$status",
                count: { $sum: 1 },
            },
        },
    ]);

    return stats;
};

// ============================================
// MODEL EXPORT
// ============================================

const Complaint = mongoose.model("Complaint", complaintSchema);

module.exports = Complaint;