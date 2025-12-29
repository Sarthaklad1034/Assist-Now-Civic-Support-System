// // backend/src/middleware/validationMiddleware.js

// const { body, param, query, validationResult } = require("express-validator");
// const { errorResponse } = require("../utils/responseHandler");
// const logger = require("../utils/logger");

// /**
//  * Validation Middleware
//  * Uses express-validator for request validation
//  */

// // Handle validation errors - FIXED: Proper error handling
// // validationMiddleware.js
// const handleValidationErrors = (req, res, next) => {
//   const errors = validationResult(req);
//   if (!errors.isEmpty()) {
//     const extractedErrors = errors.array().map((err) => ({
//       field: err.param || err.path,
//       message: err.msg,
//       value: err.value,
//     }));

//     logger.warn({
//       message: "Validation failed",
//       errors: extractedErrors,
//       path: req.originalUrl,
//       method: req.method,
//     });

//     // ✅ NEW - proper response
//     return res.status(400).json({
//       type: "response",
//       status: "error",
//       statusCode: 400,
//       message: "Validation failed",
//       errors: extractedErrors,
//       service: "civic-support-system",
//       environment: process.env.NODE_ENV || "development",
//     });
//   }
//   next();
// };

// // =============================================
// // AUTHENTICATION VALIDATIONS
// // =============================================

// exports.validateAuth = {
//   // Register validation
//   register: [
//     body("fullName")
//       .trim()
//       .notEmpty()
//       .withMessage("Full name is required")
//       .isLength({ min: 2, max: 100 })
//       .withMessage("Full name must be between 2 and 100 characters"),

//     body("email")
//       .trim()
//       .notEmpty()
//       .withMessage("Email is required")
//       .isEmail()
//       .withMessage("Please provide a valid email address")
//       .normalizeEmail(),

//     body("phoneNumber")
//       .trim()
//       .notEmpty()
//       .withMessage("Phone number is required")
//       .matches(/^[6-9]\d{9}$/)
//       .withMessage("Please provide a valid 10-digit Indian phone number"),

//     body("password")
//       .notEmpty()
//       .withMessage("Password is required")
//       .isLength({ min: 6 })
//       .withMessage("Password must be at least 6 characters long"),

//     body("address.city")
//       .optional()
//       .trim()
//       .notEmpty()
//       .withMessage("City is required if address is provided"),

//     handleValidationErrors,
//   ],

//   // Login validation
//   login: [
//     body("identifier")
//       .trim()
//       .notEmpty()
//       .withMessage("Email or phone number is required"),

//     body("password").notEmpty().withMessage("Password is required"),

//     body("fcmToken").optional().trim(),

//     body("deviceType")
//       .optional()
//       .isIn(["android", "ios", "web"])
//       .withMessage("Invalid device type"),

//     handleValidationErrors,
//   ],

//   // Verify email validation
//   verifyEmail: [
//     body("email")
//       .trim()
//       .notEmpty()
//       .withMessage("Email is required")
//       .isEmail()
//       .withMessage("Please provide a valid email address"),

//     body("otp")
//       .trim()
//       .notEmpty()
//       .withMessage("OTP is required")
//       .isLength({ min: 6, max: 6 })
//       .withMessage("OTP must be 6 digits"),

//     handleValidationErrors,
//   ],

//   // Resend verification validation
//   resendVerification: [
//     body("email")
//       .trim()
//       .notEmpty()
//       .withMessage("Email is required")
//       .isEmail()
//       .withMessage("Please provide a valid email address"),

//     handleValidationErrors,
//   ],

//   // Forgot password validation
//   forgotPassword: [
//     body("email")
//       .trim()
//       .notEmpty()
//       .withMessage("Email is required")
//       .isEmail()
//       .withMessage("Please provide a valid email address"),

//     handleValidationErrors,
//   ],

//   // Reset password validation
//   resetPassword: [
//     body("email")
//       .trim()
//       .notEmpty()
//       .withMessage("Email is required")
//       .isEmail()
//       .withMessage("Please provide a valid email address"),

//     body("otp")
//       .trim()
//       .notEmpty()
//       .withMessage("OTP is required")
//       .isLength({ min: 6, max: 6 })
//       .withMessage("OTP must be 6 digits"),

//     body("newPassword")
//       .notEmpty()
//       .withMessage("New password is required")
//       .isLength({ min: 6 })
//       .withMessage("Password must be at least 6 characters long"),

//     handleValidationErrors,
//   ],

//   // Change password validation
//   changePassword: [
//     body("currentPassword")
//       .notEmpty()
//       .withMessage("Current password is required"),

//     body("newPassword")
//       .notEmpty()
//       .withMessage("New password is required")
//       .isLength({ min: 6 })
//       .withMessage("New password must be at least 6 characters long"),

//     handleValidationErrors,
//   ],

//   // Refresh token validation
//   refreshToken: [
//     body("refreshToken").notEmpty().withMessage("Refresh token is required"),

//     handleValidationErrors,
//   ],
// };

// // =============================================
// // COMPLAINT VALIDATIONS
// // =============================================

// exports.validateComplaint = {
//   // Create complaint validation
//   create: [
//     body("title")
//       .trim()
//       .notEmpty()
//       .withMessage("Title is required")
//       .isLength({ min: 5, max: 200 })
//       .withMessage("Title must be between 5 and 200 characters"),

//     body("description")
//       .trim()
//       .notEmpty()
//       .withMessage("Description is required")
//       .isLength({ min: 10, max: 2000 })
//       .withMessage("Description must be between 10 and 2000 characters"),

//     body("category")
//       .notEmpty()
//       .withMessage("Category is required")
//       .isIn([
//         "Roads & Infrastructure",
//         "Water Supply",
//         "Electricity",
//         "Garbage & Sanitation",
//         "Street Lights",
//         "Drainage & Sewage",
//         "Public Transport",
//         "Parks & Recreation",
//         "Noise Pollution",
//         "Air Pollution",
//         "Building & Construction",
//         "Traffic & Parking",
//         "Health & Hygiene",
//         "Education",
//         "Others",
//       ])
//       .withMessage("Invalid category"),

//     body("priority")
//       .optional()
//       .isIn(["low", "medium", "high", "critical"])
//       .withMessage("Invalid priority level"),

//     body("location.address")
//       .trim()
//       .notEmpty()
//       .withMessage("Location address is required"),

//     body("location.latitude")
//       .notEmpty()
//       .withMessage("Latitude is required")
//       .isFloat({ min: -90, max: 90 })
//       .withMessage("Invalid latitude"),

//     body("location.longitude")
//       .notEmpty()
//       .withMessage("Longitude is required")
//       .isFloat({ min: -180, max: 180 })
//       .withMessage("Invalid longitude"),

//     handleValidationErrors,
//   ],

//   // Get all complaints validation
//   getAll: [
//     query("page")
//       .optional()
//       .isInt({ min: 1 })
//       .withMessage("Page must be a positive integer"),

//     query("limit")
//       .optional()
//       .isInt({ min: 1, max: 100 })
//       .withMessage("Limit must be between 1 and 100"),

//     query("status")
//       .optional()
//       .isIn([
//         "submitted",
//         "under_review",
//         "assigned",
//         "in_progress",
//         "resolved",
//         "rejected",
//         "closed",
//       ])
//       .withMessage("Invalid status"),

//     handleValidationErrors,
//   ],

//   // Get by ID validation
//   getById: [
//     param("id").isMongoId().withMessage("Invalid complaint ID"),

//     handleValidationErrors,
//   ],

//   // Assign complaint validation
//   assign: [
//     param("id").isMongoId().withMessage("Invalid complaint ID"),

//     body("departmentId")
//       .notEmpty()
//       .withMessage("Department ID is required")
//       .isMongoId()
//       .withMessage("Invalid department ID"),

//     body("staffId")
//       .notEmpty()
//       .withMessage("Staff ID is required")
//       .isMongoId()
//       .withMessage("Invalid staff ID"),

//     handleValidationErrors,
//   ],

//   // Update status validation
//   updateStatus: [
//     param("id").isMongoId().withMessage("Invalid complaint ID"),

//     body("status")
//       .notEmpty()
//       .withMessage("Status is required")
//       .isIn([
//         "submitted",
//         "under_review",
//         "assigned",
//         "in_progress",
//         "resolved",
//         "rejected",
//         "closed",
//       ])
//       .withMessage("Invalid status"),

//     body("remarks")
//       .optional()
//       .trim()
//       .isLength({ max: 500 })
//       .withMessage("Remarks cannot exceed 500 characters"),

//     handleValidationErrors,
//   ],

//   // Upvote validation
//   upvote: [
//     param("id").isMongoId().withMessage("Invalid complaint ID"),

//     handleValidationErrors,
//   ],

//   // Feedback validation
//   feedback: [
//     param("id").isMongoId().withMessage("Invalid complaint ID"),

//     body("rating")
//       .notEmpty()
//       .withMessage("Rating is required")
//       .isInt({ min: 1, max: 5 })
//       .withMessage("Rating must be between 1 and 5"),

//     body("comment")
//       .optional()
//       .trim()
//       .isLength({ max: 500 })
//       .withMessage("Comment cannot exceed 500 characters"),

//     handleValidationErrors,
//   ],

//   // Nearby complaints validation
//   nearby: [
//     query("longitude")
//       .notEmpty()
//       .withMessage("Longitude is required")
//       .isFloat({ min: -180, max: 180 })
//       .withMessage("Invalid longitude"),

//     query("latitude")
//       .notEmpty()
//       .withMessage("Latitude is required")
//       .isFloat({ min: -90, max: 90 })
//       .withMessage("Invalid latitude"),

//     query("maxDistance")
//       .optional()
//       .isInt({ min: 100, max: 50000 })
//       .withMessage("Max distance must be between 100 and 50000 meters"),

//     handleValidationErrors,
//   ],

//   // Delete validation
//   delete: [
//     param("id").isMongoId().withMessage("Invalid complaint ID"),

//     handleValidationErrors,
//   ],
// };

// // =============================================
// // USER VALIDATIONS
// // =============================================

// exports.validateUser = {
//   // Update profile validation
//   updateProfile: [
//     body("fullName")
//       .optional()
//       .trim()
//       .isLength({ min: 2, max: 100 })
//       .withMessage("Full name must be between 2 and 100 characters"),

//     body("phoneNumber")
//       .optional()
//       .trim()
//       .matches(/^[6-9]\d{9}$/)
//       .withMessage("Please provide a valid 10-digit Indian phone number"),

//     body("address.pincode")
//       .optional()
//       .trim()
//       .matches(/^\d{6}$/)
//       .withMessage("Please provide a valid 6-digit pincode"),

//     handleValidationErrors,
//   ],

//   // Notification preferences validation
//   notificationPreferences: [
//     body("email")
//       .optional()
//       .isBoolean()
//       .withMessage("Email preference must be a boolean"),

//     body("sms")
//       .optional()
//       .isBoolean()
//       .withMessage("SMS preference must be a boolean"),

//     body("push")
//       .optional()
//       .isBoolean()
//       .withMessage("Push preference must be a boolean"),

//     handleValidationErrors,
//   ],

//   // FCM token validation
//   fcmToken: [
//     body("fcmToken").notEmpty().withMessage("FCM token is required").trim(),

//     body("deviceType")
//       .optional()
//       .isIn(["android", "ios", "web"])
//       .withMessage("Invalid device type"),

//     handleValidationErrors,
//   ],

//   // Get all users validation
//   getAll: [
//     query("page")
//       .optional()
//       .isInt({ min: 1 })
//       .withMessage("Page must be a positive integer"),

//     query("limit")
//       .optional()
//       .isInt({ min: 1, max: 100 })
//       .withMessage("Limit must be between 1 and 100"),

//     query("role")
//       .optional()
//       .isIn(["citizen", "department_staff", "admin"])
//       .withMessage("Invalid role"),

//     handleValidationErrors,
//   ],

//   // Get by ID validation
//   getById: [
//     param("id").isMongoId().withMessage("Invalid user ID"),

//     handleValidationErrors,
//   ],

//   // Toggle status validation
//   toggleStatus: [
//     param("id").isMongoId().withMessage("Invalid user ID"),

//     body("isActive")
//       .notEmpty()
//       .withMessage("isActive is required")
//       .isBoolean()
//       .withMessage("isActive must be a boolean"),

//     handleValidationErrors,
//   ],

//   // Update role validation
//   updateRole: [
//     param("id").isMongoId().withMessage("Invalid user ID"),

//     body("role")
//       .notEmpty()
//       .withMessage("Role is required")
//       .isIn(["citizen", "department_staff", "admin"])
//       .withMessage("Invalid role"),

//     body("department")
//       .optional()
//       .isMongoId()
//       .withMessage("Invalid department ID"),

//     body("designation")
//       .optional()
//       .trim()
//       .isLength({ max: 100 })
//       .withMessage("Designation cannot exceed 100 characters"),

//     handleValidationErrors,
//   ],

//   // Delete user validation
//   deleteUser: [
//     param("id").isMongoId().withMessage("Invalid user ID"),

//     handleValidationErrors,
//   ],
// };

// // Export the handleValidationErrors separately if needed
// exports.handleValidationErrors = handleValidationErrors;

// backend/src/middleware/validationMiddleware.js

const { body, param, query, validationResult } = require("express-validator");
const logger = require("../utils/logger");

/**
 * Handle validation errors
 */
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    const extractedErrors = errors.array().map((err) => ({
      field: err.path || err.param,
      message: err.msg,
      value: err.value,
    }));

    logger.warn({
      message: "Validation failed",
      errors: extractedErrors,
      path: req.originalUrl,
    });

    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: extractedErrors,
    });
  }

  next();
};

// =============================================
// AUTHENTICATION VALIDATIONS
// =============================================

exports.validateAuth = {
  register: [
    body("fullName")
      .trim()
      .notEmpty()
      .withMessage("Full name is required")
      .isLength({ min: 2, max: 100 })
      .withMessage("Full name must be between 2-100 characters"),

    body("email")
      .trim()
      .notEmpty()
      .withMessage("Email is required")
      .isEmail()
      .withMessage("Invalid email format")
      .normalizeEmail(),

    body("phoneNumber")
      .trim()
      .notEmpty()
      .withMessage("Phone number is required")
      .matches(/^[6-9]\d{9}$/)
      .withMessage("Invalid phone number format"),

    body("password")
      .notEmpty()
      .withMessage("Password is required")
      .isLength({ min: 6 })
      .withMessage("Password must be at least 6 characters"),

    handleValidationErrors,
  ],

  login: [
    body("identifier")
      .trim()
      .notEmpty()
      .withMessage("Email or phone number is required"),

    body("password").notEmpty().withMessage("Password is required"),

    handleValidationErrors,
  ],

  verifyEmail: [
    body("email")
      .trim()
      .notEmpty()
      .withMessage("Email is required")
      .isEmail()
      .withMessage("Invalid email format"),

    body("otp")
      .trim()
      .notEmpty()
      .withMessage("OTP is required")
      .isLength({ min: 6, max: 6 })
      .withMessage("OTP must be 6 digits"),

    handleValidationErrors,
  ],

  resendVerification: [
    body("email")
      .trim()
      .notEmpty()
      .withMessage("Email is required")
      .isEmail()
      .withMessage("Invalid email format"),

    handleValidationErrors,
  ],

  forgotPassword: [
    body("email")
      .trim()
      .notEmpty()
      .withMessage("Email is required")
      .isEmail()
      .withMessage("Invalid email format"),

    handleValidationErrors,
  ],

  resetPassword: [
    body("email")
      .trim()
      .notEmpty()
      .withMessage("Email is required")
      .isEmail()
      .withMessage("Invalid email format"),

    body("otp")
      .trim()
      .notEmpty()
      .withMessage("OTP is required")
      .isLength({ min: 6, max: 6 })
      .withMessage("OTP must be 6 digits"),

    body("newPassword")
      .notEmpty()
      .withMessage("New password is required")
      .isLength({ min: 6 })
      .withMessage("Password must be at least 6 characters"),

    handleValidationErrors,
  ],

  changePassword: [
    body("currentPassword")
      .notEmpty()
      .withMessage("Current password is required"),

    body("newPassword")
      .notEmpty()
      .withMessage("New password is required")
      .isLength({ min: 6 })
      .withMessage("New password must be at least 6 characters"),

    handleValidationErrors,
  ],

  refreshToken: [
    body("refreshToken").notEmpty().withMessage("Refresh token is required"),

    handleValidationErrors,
  ],
};

// =============================================
// USER VALIDATIONS
// =============================================

exports.validateUser = {
  updateProfile: [
    body("fullName")
      .optional()
      .trim()
      .isLength({ min: 2, max: 100 })
      .withMessage("Full name must be between 2-100 characters"),

    body("phoneNumber")
      .optional()
      .trim()
      .matches(/^[6-9]\d{9}$/)
      .withMessage("Invalid phone number format"),

    body("address.pincode")
      .optional()
      .trim()
      .matches(/^\d{6}$/)
      .withMessage("Invalid pincode format"),

    handleValidationErrors,
  ],

  notificationPreferences: [
    body("email")
      .optional()
      .isBoolean()
      .withMessage("Email preference must be boolean"),

    body("sms")
      .optional()
      .isBoolean()
      .withMessage("SMS preference must be boolean"),

    body("push")
      .optional()
      .isBoolean()
      .withMessage("Push preference must be boolean"),

    handleValidationErrors,
  ],

  fcmToken: [
    body("fcmToken").notEmpty().withMessage("FCM token is required").trim(),

    body("deviceType")
      .optional()
      .isIn(["android", "ios", "web"])
      .withMessage("Invalid device type"),

    handleValidationErrors,
  ],

  getAll: [
    query("page")
      .optional()
      .isInt({ min: 1 })
      .withMessage("Page must be positive integer"),

    query("limit")
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage("Limit must be between 1-100"),

    query("role")
      .optional()
      .isIn(["citizen", "department_staff", "admin"])
      .withMessage("Invalid role"),

    handleValidationErrors,
  ],

  getById: [
    param("id").isMongoId().withMessage("Invalid user ID"),

    handleValidationErrors,
  ],

  toggleStatus: [
    param("id").isMongoId().withMessage("Invalid user ID"),

    body("isActive")
      .notEmpty()
      .withMessage("isActive is required")
      .isBoolean()
      .withMessage("isActive must be boolean"),

    handleValidationErrors,
  ],

  updateRole: [
    param("id").isMongoId().withMessage("Invalid user ID"),

    body("role")
      .notEmpty()
      .withMessage("Role is required")
      .isIn(["citizen", "department_staff", "admin"])
      .withMessage("Invalid role"),

    body("department")
      .optional()
      .isMongoId()
      .withMessage("Invalid department ID"),

    handleValidationErrors,
  ],

  deleteUser: [
    param("id").isMongoId().withMessage("Invalid user ID"),

    handleValidationErrors,
  ],
};

// =============================================
// DEPARTMENT VALIDATIONS
// =============================================

exports.validateDepartment = {
  create: [
    body("name")
      .trim()
      .notEmpty()
      .withMessage("Department name is required")
      .isLength({ min: 3, max: 100 })
      .withMessage("Name must be between 3-100 characters"),

    body("code")
      .trim()
      .notEmpty()
      .withMessage("Department code is required")
      .matches(/^[A-Z0-9]{2,10}$/)
      .withMessage("Code must be 2-10 uppercase alphanumeric characters"),

    body("categories")
      .optional()
      .isArray()
      .withMessage("Categories must be an array"),

    handleValidationErrors,
  ],

  update: [
    param("id").isMongoId().withMessage("Invalid department ID"),

    body("name")
      .optional()
      .trim()
      .isLength({ min: 3, max: 100 })
      .withMessage("Name must be between 3-100 characters"),

    body("code")
      .optional()
      .trim()
      .matches(/^[A-Z0-9]{2,10}$/)
      .withMessage("Code must be 2-10 uppercase alphanumeric characters"),

    handleValidationErrors,
  ],

  getById: [
    param("id").isMongoId().withMessage("Invalid department ID"),

    handleValidationErrors,
  ],

  delete: [
    param("id").isMongoId().withMessage("Invalid department ID"),

    handleValidationErrors,
  ],

  addStaff: [
    param("id").isMongoId().withMessage("Invalid department ID"),

    body("userId")
      .notEmpty()
      .withMessage("User ID is required")
      .isMongoId()
      .withMessage("Invalid user ID"),

    body("designation")
      .optional()
      .trim()
      .isLength({ max: 100 })
      .withMessage("Designation cannot exceed 100 characters"),

    handleValidationErrors,
  ],

  removeStaff: [
    param("id").isMongoId().withMessage("Invalid department ID"),

    param("userId").isMongoId().withMessage("Invalid user ID"),

    handleValidationErrors,
  ],

  updateSLA: [
    param("id").isMongoId().withMessage("Invalid department ID"),

    body("defaultResolutionTime")
      .optional()
      .isInt({ min: 1 })
      .withMessage("Resolution time must be at least 1 hour"),

    handleValidationErrors,
  ],

  toggleStatus: [
    param("id").isMongoId().withMessage("Invalid department ID"),

    body("isActive")
      .optional()
      .isBoolean()
      .withMessage("isActive must be boolean"),

    body("isAvailable")
      .optional()
      .isBoolean()
      .withMessage("isAvailable must be boolean"),

    handleValidationErrors,
  ],
};

// =============================================
// COMPLAINT VALIDATIONS
// =============================================

exports.validateComplaint = {
  create: [
    body("title")
      .trim()
      .notEmpty()
      .withMessage("Title is required")
      .isLength({ min: 5, max: 200 })
      .withMessage("Title must be between 5-200 characters"),

    body("description")
      .trim()
      .notEmpty()
      .withMessage("Description is required")
      .isLength({ min: 10, max: 2000 })
      .withMessage("Description must be between 10-2000 characters"),

    body("category").notEmpty().withMessage("Category is required"),

    body("location.address")
      .trim()
      .notEmpty()
      .withMessage("Location address is required"),

    body("location.latitude")
      .notEmpty()
      .withMessage("Latitude is required")
      .isFloat({ min: -90, max: 90 })
      .withMessage("Invalid latitude"),

    body("location.longitude")
      .notEmpty()
      .withMessage("Longitude is required")
      .isFloat({ min: -180, max: 180 })
      .withMessage("Invalid longitude"),

    handleValidationErrors,
  ],

  getAll: [
    query("page")
      .optional()
      .isInt({ min: 1 })
      .withMessage("Page must be positive integer"),

    query("limit")
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage("Limit must be between 1-100"),

    handleValidationErrors,
  ],

  getById: [
    param("id").isMongoId().withMessage("Invalid complaint ID"),

    handleValidationErrors,
  ],

  assign: [
    param("id").isMongoId().withMessage("Invalid complaint ID"),

    body("departmentId")
      .notEmpty()
      .withMessage("Department ID is required")
      .isMongoId()
      .withMessage("Invalid department ID"),

    body("staffId")
      .notEmpty()
      .withMessage("Staff ID is required")
      .isMongoId()
      .withMessage("Invalid staff ID"),

    handleValidationErrors,
  ],

  updateStatus: [
    param("id").isMongoId().withMessage("Invalid complaint ID"),

    body("status")
      .notEmpty()
      .withMessage("Status is required")
      .isIn([
        "submitted",
        "under_review",
        "assigned",
        "in_progress",
        "resolved",
        "rejected",
        "closed",
      ])
      .withMessage("Invalid status"),

    handleValidationErrors,
  ],

  upvote: [
    param("id").isMongoId().withMessage("Invalid complaint ID"),

    handleValidationErrors,
  ],

  feedback: [
    param("id").isMongoId().withMessage("Invalid complaint ID"),

    body("rating")
      .notEmpty()
      .withMessage("Rating is required")
      .isInt({ min: 1, max: 5 })
      .withMessage("Rating must be between 1-5"),

    handleValidationErrors,
  ],

  delete: [
    param("id").isMongoId().withMessage("Invalid complaint ID"),

    handleValidationErrors,
  ],
};

exports.handleValidationErrors = handleValidationErrors;
