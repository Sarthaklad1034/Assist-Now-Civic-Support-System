// const mongoose = require("mongoose");
// const bcrypt = require("bcryptjs");
// const jwt = require("jsonwebtoken");
// const { config } = require("../config/env");

// const userSchema = new mongoose.Schema({
//     fullName: {
//         type: String,
//         required: [true, "Full name is required"],
//         trim: true,
//         minlength: 2,
//         maxlength: 100,
//     },
//     email: {
//         type: String,
//         required: [true, "Email is required"],
//         unique: true,
//         lowercase: true,
//         trim: true,
//         // FIX: Use a robust email regex
//         match: [
//             /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/,
//             "Invalid email format",
//         ],
//         index: true,
//     },
//     phoneNumber: {
//         type: String,
//         required: [true, "Phone number is required"],
//         unique: true,
//         trim: true,
//         // FIX: Correctly escape '\d' for digit
//         match: [/^[6-9]\d{9}$/, "Invalid phone number"],
//         index: true,
//     },
//     password: {
//         type: String,
//         required: [true, "Password is required"],
//         minlength: 6,
//         select: false, // Do not return password by default
//     },
//     role: {
//         type: String,
//         enum: ["citizen", "admin", "department_staff"],
//         default: "citizen",
//     },
//     // FIX: Changed address to a structured object to match your input data
//     address: {
//         city: { type: String, trim: true, default: "" },
//         state: { type: String, trim: true, default: "" },
//         // You can add more fields like street, zip, etc. here
//     },
//     profileImage: {
//         type: String,
//         default: "default.jpg",
//     },
//     department: {
//         type: mongoose.Schema.Types.ObjectId,
//         ref: "Department",
//         // Only required if role is department_staff
//         required: function() {
//             return this.role === "department_staff";
//         },
//     },
//     designation: {
//         type: String,
//         trim: true,
//         maxlength: 100,
//         // Only set if role is department_staff
//         default: function() {
//             return this.role === "department_staff" ? "Staff" : "";
//         },
//     },
//     isActive: {
//         type: Boolean,
//         default: true,
//     },
//     isVerified: {
//         type: Boolean,
//         default: false,
//     },
//     statistics: {
//         complaintsFiled: { type: Number, default: 0 },
//         complaintsResolved: { type: Number, default: 0 },
//     },
//     emailVerificationToken: String,
//     emailVerificationExpires: Date,
//     passwordResetToken: String,
//     passwordResetExpires: Date,
//     passwordChangedAt: Date,
//     fcmTokens: [String],
// }, {
//     timestamps: true,
// });

// userSchema.pre("save", async function() {
//     // 1. Check if the password was modified
//     if (!this.isModified("password")) {
//         return; // Exit early, no next() needed
//     }

//     // 2. Hash password ASYNCHRONOUSLY (recommended for Mongoose 7+)
//     try {
//         const salt = await bcrypt.genSalt(10);
//         this.password = await bcrypt.hash(this.password, salt);
//     } catch (error) {
//         // Throw the error to let Mongoose handle it
//         throw new Error(`Password hashing failed: ${error.message}`);
//     }

//     // 3. Update password changed timestamp
//     if (!this.isNew) {
//         this.passwordChangedAt = Date.now() - 1000;
//     }

//     // No need to call next() in async functions
// });

// // ============================================
// // INSTANCE METHODS
// // ============================================

// /**
//  * Compare entered password with hashed password in DB
//  * @param {string} enteredPassword
//  * @returns {Promise<boolean>}
//  */
// userSchema.methods.comparePassword = async function(enteredPassword) {
//     if (!this.password) {
//         throw new Error("Password field not selected for comparison");
//     }
//     return await bcrypt.compare(enteredPassword, this.password);
// };

// /**
//  * Check if password was changed after JWT was issued
//  * @param {number} JWTTimestamp - JWT issued at timestamp
//  * @returns {boolean}
//  */
// userSchema.methods.changedPasswordAfter = function(JWTTimestamp) {
//     if (this.passwordChangedAt) {
//         const changedTimestamp = parseInt(
//             this.passwordChangedAt.getTime() / 1000,
//             10
//         );
//         return JWTTimestamp < changedTimestamp;
//     }
//     // Password not changed
//     return false;
// };

// /**
//  * Generate JWT token
//  * @returns {string}
//  */
// userSchema.methods.getSignedJwtToken = function() {
//     return jwt.sign({ id: this._id }, config.jwt.secret, {
//         expiresIn: config.jwt.expiresIn,
//     });
// };

// /**
//  * Generate JWT Refresh Token
//  * @returns {string}
//  */
// userSchema.methods.getSignedRefreshToken = function() {
//     return jwt.sign({ id: this._id }, config.jwt.refreshSecret, {
//         expiresIn: config.jwt.refreshExpiresIn,
//     });
// };

// /**
//  * Generate email verification token (using a random number for simplicity)
//  * @returns {string}
//  */
// userSchema.methods.generateEmailVerificationToken = function() {
//     const verificationToken = Math.floor(
//         100000 + Math.random() * 900000
//     ).toString();

//     this.emailVerificationToken = bcrypt.hashSync(verificationToken, 10);
//     this.emailVerificationExpires = Date.now() + 10 * 60 * 1000; // Expires in 10 minutes

//     return verificationToken;
// };

// /**
//  * Generate password reset token
//  * @returns {string}
//  */
// userSchema.methods.generatePasswordResetToken = function() {
//     const resetToken = Math.floor(100000 + Math.random() * 900000).toString();

//     this.passwordResetToken = bcrypt.hashSync(resetToken, 10);
//     this.passwordResetExpires = Date.now() + 10 * 60 * 1000; // Expires in 10 minutes

//     return resetToken;
// };

// /**
//  * Add FCM token to the list
//  * @param {string} token - The Firebase Cloud Messaging token
//  */
// userSchema.methods.addFCMToken = function(token) {
//     if (token && !this.fcmTokens.includes(token)) {
//         this.fcmTokens.push(token);
//     }
// };

// /**
//  * Remove FCM token from the list
//  * @param {string} token - The Firebase Cloud Messaging token
//  */
// userSchema.methods.removeFCMToken = function(token) {
//     this.fcmTokens = this.fcmTokens.filter((t) => t !== token);
// };

// /**
//  * Update user statistics (e.g., complaintsFiled)
//  * @param {string} field - The statistic field to update
//  * @param {'increment'|'decrement'} action - Action to perform
//  */
// userSchema.methods.updateStatistic = function(field, action) {
//     if (!this.statistics) {
//         this.statistics = {};
//     }

//     if (action === "increment") {
//         this.statistics[field] = (this.statistics[field] || 0) + 1;
//     } else if (action === "decrement") {
//         this.statistics[field] = Math.max((this.statistics[field] || 0) - 1, 0);
//     }
// };

// /**
//  * Returns a safe object for API response (removes sensitive fields)
//  * @returns {object}
//  */
// userSchema.methods.toSafeObject = function() {
//     const userObject = this.toObject();
//     delete userObject.password;
//     delete userObject.passwordResetToken;
//     delete userObject.passwordResetExpires;
//     delete userObject.emailVerificationToken;
//     delete userObject.emailVerificationExpires;
//     delete userObject.__v;
//     return userObject;
// };

// // ============================================
// // STATIC METHODS
// // ============================================

// userSchema.statics.findByCredentials = async function(identifier) {
//     const isEmail = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/.test(
//         identifier
//     );
//     const query = isEmail ? { email: identifier } : { phoneNumber: identifier };
//     return await this.findOne(query).select("+password");
// };

// userSchema.statics.getUsersByRole = async function(role) {
//     return await this.find({ role, isActive: true }).select("-password");
// };

// userSchema.statics.getDepartmentStaff = async function(departmentId) {
//     return await this.find({
//         department: departmentId,
//         role: { $in: ["department_staff", "admin"] },
//         isActive: true,
//     }).populate("department", "name code");
// };

// module.exports = mongoose.model("User", userSchema);

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { config } = require("../config/env");

const userSchema = new mongoose.Schema({
    fullName: {
        type: String,
        required: [true, "Full name is required"],
        trim: true,
        minlength: 2,
        maxlength: 100,
    },
    email: {
        type: String,
        required: [true, "Email is required"],
        unique: true,
        lowercase: true,
        trim: true,
        match: [
            /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/,
            "Invalid email format",
        ],
        index: true,
    },
    phoneNumber: {
        type: String,
        required: [true, "Phone number is required"],
        unique: true,
        trim: true,
        match: [/^[6-9]\d{9}$/, "Invalid phone number"],
        index: true,
    },
    password: {
        type: String,
        required: [true, "Password is required"],
        minlength: 6,
        select: false,
    },
    role: {
        type: String,
        enum: ["citizen", "admin", "department_staff"],
        default: "citizen",
    },
    address: {
        city: { type: String, trim: true, default: "" },
        state: { type: String, trim: true, default: "" },
    },
    profileImage: {
        type: String,
        default: "default.jpg",
    },
    department: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Department",
        required: function() {
            return this.role === "department_staff";
        },
    },
    designation: {
        type: String,
        trim: true,
        maxlength: 100,
        default: function() {
            return this.role === "department_staff" ? "Staff" : "";
        },
    },
    isActive: {
        type: Boolean,
        default: true,
    },
    isVerified: {
        type: Boolean,
        default: false,
    },
    statistics: {
        totalComplaints: { type: Number, default: 0 },
        pendingComplaints: { type: Number, default: 0 },
        resolvedComplaints: { type: Number, default: 0 },
        rejectedComplaints: { type: Number, default: 0 },
    },

    // ========================================
    // ✅ FIX: Change fcmTokens from [String] to array of objects
    // ========================================
    fcmTokens: [{
        token: {
            type: String,
            required: true,
        },
        deviceType: {
            type: String,
            enum: ["android", "ios", "web"],
            default: "android",
        },
        platform: {
            type: String,
            default: "android",
        },
        addedAt: {
            type: Date,
            default: Date.now,
        },
        isActive: {
            type: Boolean,
            default: true,
        },
    }, ],

    // Notification preferences
    notificationPreferences: {
        push: { type: Boolean, default: true },
        email: { type: Boolean, default: true },
        sms: { type: Boolean, default: false },
        complaintUpdates: { type: Boolean, default: true },
        feedbackRequests: { type: Boolean, default: true },
        nearbyComplaints: { type: Boolean, default: false },
        departmentAnnouncements: { type: Boolean, default: true },
        systemNotifications: { type: Boolean, default: true },
    },

    emailVerificationToken: String,
    emailVerificationExpires: Date,
    passwordResetToken: String,
    passwordResetExpires: Date,
    passwordChangedAt: Date,
    lastLogin: Date,
}, {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
});

// ============================================
// VIRTUAL FIELDS
// ============================================

/**
 * Virtual populate for user's complaints
 */
userSchema.virtual("complaints", {
    ref: "Complaint",
    localField: "_id",
    foreignField: "citizen",
    options: {
        limit: 5,
        sort: { createdAt: -1 },
        select: "complaintId title status category createdAt",
    },
});

/**
 * Virtual populate for assigned complaints (for staff)
 */
userSchema.virtual("assignedComplaints", {
    ref: "Complaint",
    localField: "_id",
    foreignField: "assignedTo",
    options: {
        sort: { createdAt: -1 },
        select: "complaintId title status priority createdAt",
    },
});

// ============================================
// MIDDLEWARE
// ============================================

userSchema.pre("save", async function() {
    if (!this.isModified("password")) {
        return;
    }

    try {
        const salt = await bcrypt.genSalt(10);
        this.password = await bcrypt.hash(this.password, salt);
    } catch (error) {
        throw new Error(`Password hashing failed: ${error.message}`);
    }

    if (!this.isNew) {
        this.passwordChangedAt = Date.now() - 1000;
    }
});

// ============================================
// INSTANCE METHODS
// ============================================

/**
 * Update user statistics
 * @param {String} operation - 'increment' or 'decrement'
 * @param {String} field - Field to update (e.g., 'totalComplaints', 'pendingComplaints')
 * @param {Number} value - Value to increment/decrement (default: 1)
 */
userSchema.methods.updateStatistics = function(operation, field, value = 1) {
    // Initialize statistics object if it doesn't exist
    if (!this.statistics) {
        this.statistics = {
            totalComplaints: 0,
            pendingComplaints: 0,
            resolvedComplaints: 0,
            rejectedComplaints: 0,
        };
    }

    // Validate field
    const validFields = [
        "totalComplaints",
        "pendingComplaints",
        "resolvedComplaints",
        "rejectedComplaints",
    ];

    if (!validFields.includes(field)) {
        throw new Error(
            `Invalid field: ${field}. Must be one of: ${validFields.join(", ")}`
        );
    }

    // Perform the operation
    if (operation === "increment") {
        this.statistics[field] = (this.statistics[field] || 0) + value;
    } else if (operation === "decrement") {
        this.statistics[field] = Math.max(0, (this.statistics[field] || 0) - value);
    } else {
        throw new Error(
            `Invalid operation: ${operation}. Use 'increment' or 'decrement'`
        );
    }

    // Mark the field as modified for Mongoose to save it
    this.markModified("statistics");
};

/**
 * Get user complaint statistics
 * @returns {Object} - User statistics
 */
userSchema.methods.getStatistics = function() {
    return {
        totalComplaints: (this.statistics && this.statistics.totalComplaints) || 0,
        pendingComplaints:
            (this.statistics && this.statistics.pendingComplaints) || 0,
        resolvedComplaints:
            (this.statistics && this.statistics.resolvedComplaints) || 0,
        rejectedComplaints:
            (this.statistics && this.statistics.rejectedComplaints) || 0,
        resolutionRate: this.statistics && this.statistics.totalComplaints > 0 ?
            (
                (this.statistics.resolvedComplaints /
                    this.statistics.totalComplaints) *
                100
            ).toFixed(2) :
            0,
    };
};

/**
 * Reset user statistics
 */
userSchema.methods.resetStatistics = function() {
    this.statistics = {
        totalComplaints: 0,
        pendingComplaints: 0,
        resolvedComplaints: 0,
        rejectedComplaints: 0,
    };
    this.markModified("statistics");
};

/**
 * Compare entered password with hashed password in DB
 */
userSchema.methods.comparePassword = async function(enteredPassword) {
    if (!this.password) {
        throw new Error("Password field not selected for comparison");
    }
    return await bcrypt.compare(enteredPassword, this.password);
};

/**
 * Check if password was changed after JWT was issued
 */
userSchema.methods.changedPasswordAfter = function(JWTTimestamp) {
    if (this.passwordChangedAt) {
        const changedTimestamp = parseInt(
            this.passwordChangedAt.getTime() / 1000,
            10
        );
        return JWTTimestamp < changedTimestamp;
    }
    return false;
};

/**
 * Generate JWT token
 */
userSchema.methods.getSignedJwtToken = function() {
    return jwt.sign({ id: this._id }, config.jwt.secret, {
        expiresIn: config.jwt.expiresIn,
    });
};

/**
 * Generate JWT Refresh Token
 */
userSchema.methods.getSignedRefreshToken = function() {
    return jwt.sign({ id: this._id }, config.jwt.refreshSecret, {
        expiresIn: config.jwt.refreshExpiresIn,
    });
};

/**
 * Generate email verification token
 */
userSchema.methods.generateEmailVerificationToken = function() {
    const verificationToken = Math.floor(
        100000 + Math.random() * 900000
    ).toString();

    this.emailVerificationToken = bcrypt.hashSync(verificationToken, 10);
    this.emailVerificationExpires = Date.now() + 10 * 60 * 1000;

    return verificationToken;
};

/**
 * Generate password reset token
 */
userSchema.methods.generatePasswordResetToken = function() {
    const resetToken = Math.floor(100000 + Math.random() * 900000).toString();

    this.passwordResetToken = bcrypt.hashSync(resetToken, 10);
    this.passwordResetExpires = Date.now() + 10 * 60 * 1000;

    return resetToken;
};

// ========================================
// ✅ UPDATED: addFCMToken method (now works with object structure)
// ========================================
userSchema.methods.addFCMToken = function(token, deviceType = "android") {
    if (!token) return;

    // Check if token already exists
    const existingTokenIndex = this.fcmTokens.findIndex((t) => t.token === token);

    if (existingTokenIndex !== -1) {
        // Update existing token
        this.fcmTokens[existingTokenIndex].addedAt = new Date();
        this.fcmTokens[existingTokenIndex].isActive = true;
        this.fcmTokens[existingTokenIndex].deviceType = deviceType;
        this.fcmTokens[existingTokenIndex].platform = deviceType;
    } else {
        // Add new token
        this.fcmTokens.push({
            token,
            deviceType,
            platform: deviceType,
            addedAt: new Date(),
            isActive: true,
        });
    }

    // Keep only last 5 tokens
    if (this.fcmTokens.length > 5) {
        this.fcmTokens = this.fcmTokens.slice(-5);
    }
};

// ========================================
// ✅ UPDATED: removeFCMToken method
// ========================================
userSchema.methods.removeFCMToken = function(token) {
    if (!token) return;
    this.fcmTokens = this.fcmTokens.filter((t) => t.token !== token);
};

// ========================================
// ✅ NEW: getActiveFCMTokens method
// ========================================
userSchema.methods.getActiveFCMTokens = function() {
    return this.fcmTokens.filter((t) => t.isActive).map((t) => t.token);
};

// ========================================
// ✅ NEW: deactivateFCMToken method
// ========================================
userSchema.methods.deactivateFCMToken = function(token) {
    const tokenIndex = this.fcmTokens.findIndex((t) => t.token === token);
    if (tokenIndex !== -1) {
        this.fcmTokens[tokenIndex].isActive = false;
    }
};

/**
 * Update user statistics
 */
userSchema.methods.updateStatistic = function(field, action) {
    if (!this.statistics) {
        this.statistics = {};
    }

    if (action === "increment") {
        this.statistics[field] = (this.statistics[field] || 0) + 1;
    } else if (action === "decrement") {
        this.statistics[field] = Math.max((this.statistics[field] || 0) - 1, 0);
    }
};

/**
 * Returns a safe object for API response (removes sensitive fields)
 */
userSchema.methods.toSafeObject = function() {
    const userObject = this.toObject({ virtuals: true }); // Include virtuals
    delete userObject.password;
    delete userObject.passwordResetToken;
    delete userObject.passwordResetExpires;
    delete userObject.emailVerificationToken;
    delete userObject.emailVerificationExpires;
    delete userObject.__v;
    return userObject;
};

// ============================================
// STATIC METHODS
// ============================================

userSchema.statics.findByCredentials = async function(identifier) {
    const isEmail = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/.test(
        identifier
    );
    const query = isEmail ? { email: identifier } : { phoneNumber: identifier };
    return await this.findOne(query).select("+password");
};

userSchema.statics.getUsersByRole = async function(role) {
    return await this.find({ role, isActive: true }).select("-password");
};

userSchema.statics.getDepartmentStaff = async function(departmentId) {
    return await this.find({
        department: departmentId,
        role: { $in: ["department_staff", "admin"] },
        isActive: true,
    }).populate("department", "name code");
};

module.exports = mongoose.model("User", userSchema);