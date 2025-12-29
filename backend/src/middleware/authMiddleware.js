// // backend/src/middleware/authMiddleware.js

// const jwt = require("jsonwebtoken");
// const User = require("../models/User");
// const { config } = require("../config/env");
// const {
//   errorResponse,
//   unauthorizedResponse,
//   forbiddenResponse,
// } = require("../utils/responseHandler");
// const logger = require("../utils/logger");

// /**
//  * Protect routes - Verify JWT token
//  * Adds user object to req.user
//  */
// exports.protect = async (req, res, next) => {
//   try {
//     let token;

//     // Check for token in Authorization header
//     if (
//       req.headers.authorization &&
//       req.headers.authorization.startsWith("Bearer")
//     ) {
//       token = req.headers.authorization.split(" ")[1];
//     }

//     // Check if token exists
//     if (!token) {
//       return unauthorizedResponse(
//         res,
//         "Not authorized. Please login to access this resource."
//       );
//     }

//     try {
//       // Verify token
//       const decoded = jwt.verify(token, config.jwt.secret);

//       // Get user from token
//       const user = await User.findById(decoded.id).select("-password");

//       if (!user) {
//         return unauthorizedResponse(res, "User not found. Token is invalid.");
//       }

//       // Check if user is active
//       if (!user.isActive) {
//         return forbiddenResponse(
//           res,
//           "Your account has been deactivated. Please contact support."
//         );
//       }

//       // Check if user changed password after token was issued
//       if (user.changedPasswordAfter(decoded.iat)) {
//         return unauthorizedResponse(
//           res,
//           "Password recently changed. Please login again."
//         );
//       }

//       // Grant access to protected route
//       req.user = {
//         id: user._id.toString(),
//         email: user.email,
//         role: user.role,
//         department: user.department,
//         fullName: user.fullName,
//       };

//       next();
//     } catch (error) {
//       if (error.name === "JsonWebTokenError") {
//         return unauthorizedResponse(res, "Invalid token. Please login again.");
//       }
//       if (error.name === "TokenExpiredError") {
//         return unauthorizedResponse(res, "Token expired. Please login again.");
//       }
//       throw error;
//     }
//   } catch (error) {
//     logger.error(`Auth middleware error: ${error.message}`);
//     return errorResponse(res, "Authentication failed", 500);
//   }
// };

// /**
//  * Restrict access to specific roles
//  * Usage: restrictTo('admin', 'department_staff')
//  */
// exports.restrictTo = (...roles) => {
//   return (req, res, next) => {
//     // Check if user role is in allowed roles
//     if (!roles.includes(req.user.role)) {
//       return forbiddenResponse(
//         res,
//         `Access denied. This action requires ${roles.join(" or ")} role.`
//       );
//     }
//     next();
//   };
// };

// /**
//  * Optional authentication - doesn't fail if no token
//  * Useful for routes that work differently for authenticated users
//  */
// exports.optionalAuth = async (req, res, next) => {
//   try {
//     let token;

//     if (
//       req.headers.authorization &&
//       req.headers.authorization.startsWith("Bearer")
//     ) {
//       token = req.headers.authorization.split(" ")[1];
//     }

//     if (!token) {
//       return next();
//     }

//     try {
//       const decoded = jwt.verify(token, config.jwt.secret);
//       const user = await User.findById(decoded.id).select("-password");

//       if (user && user.isActive) {
//         req.user = {
//           id: user._id.toString(),
//           email: user.email,
//           role: user.role,
//           department: user.department,
//           fullName: user.fullName,
//         };
//       }
//     } catch (error) {
//       // Silently fail for optional auth
//       logger.warn(`Optional auth failed: ${error.message}`);
//     }

//     next();
//   } catch (error) {
//     logger.error(`Optional auth middleware error: ${error.message}`);
//     next();
//   }
// };

// /**
//  * Check if user owns the resource
//  * Useful for routes like /users/:id where user can only access their own data
//  */
// exports.checkResourceOwnership = (resourceUserIdField = "userId") => {
//   return (req, res, next) => {
//     const resourceUserId =
//       req.params[resourceUserIdField] || req.body[resourceUserIdField];

//     // Admin can access all resources
//     if (req.user.role === "admin") {
//       return next();
//     }

//     // Check if user owns the resource
//     if (resourceUserId !== req.user.id) {
//       return forbiddenResponse(
//         res,
//         "You don't have permission to access this resource."
//       );
//     }

//     next();
//   };
// };

// /**
//  * Check if user belongs to specific department
//  * Useful for department-specific routes
//  */
// exports.checkDepartmentAccess = async (req, res, next) => {
//   try {
//     const departmentId = req.params.departmentId || req.body.departmentId;

//     // Admin can access all departments
//     if (req.user.role === "admin") {
//       return next();
//     }

//     // Check if user's department matches
//     if (
//       req.user.department &&
//       req.user.department.toString() === departmentId
//     ) {
//       return next();
//     }

//     return forbiddenResponse(res, "You don't have access to this department.");
//   } catch (error) {
//     logger.error(`Department access check error: ${error.message}`);
//     return errorResponse(res, "Access check failed", 500);
//   }
// };

// /**
//  * Verify email is verified
//  * Useful for routes that require verified email
//  */
// exports.requireVerifiedEmail = async (req, res, next) => {
//   try {
//     const user = await User.findById(req.user.id);

//     if (!user.isVerified) {
//       return forbiddenResponse(
//         res,
//         "Please verify your email to access this feature."
//       );
//     }

//     next();
//   } catch (error) {
//     logger.error(`Email verification check error: ${error.message}`);
//     return errorResponse(res, "Verification check failed", 500);
//   }
// };

// /**
//  * Rate limiting for authentication routes
//  * Prevents brute force attacks
//  */
// exports.authRateLimit = require("express-rate-limit")({
//   windowMs: 15 * 60 * 1000, // 15 minutes
//   max: 5, // 5 requests per windowMs
//   message: "Too many login attempts. Please try again after 15 minutes.",
//   standardHeaders: true,
//   legacyHeaders: false,
//   handler: (req, res) => {
//     return errorResponse(
//       res,
//       "Too many login attempts. Please try again after 15 minutes.",
//       429
//     );
//   },
// });

// /**
//  * General API rate limiting
//  */
// exports.apiRateLimit = require("express-rate-limit")({
//   windowMs: 15 * 60 * 1000, // 15 minutes
//   max: 100, // 100 requests per windowMs
//   message: "Too many requests. Please try again later.",
//   standardHeaders: true,
//   legacyHeaders: false,
//   handler: (req, res) => {
//     return errorResponse(
//       res,
//       "Too many requests. Please try again later.",
//       429
//     );
//   },
// });

// backend/src/middleware/authMiddleware.js

const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { config } = require("../config/env");
const logger = require("../utils/logger");

/**
 * Protect routes - Verify JWT token
 */
exports.protect = async(req, res, next) => {
    try {
        // 1. Get token from header
        let token;
        if (
            req.headers.authorization &&
            req.headers.authorization.startsWith("Bearer")
        ) {
            token = req.headers.authorization.split(" ")[1];
        }

        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Not authorized. Please login to access this resource.",
            });
        }

        // 2. Verify token
        let decoded;
        try {
            decoded = jwt.verify(token, config.jwt.secret);
        } catch (error) {
            if (error.name === "TokenExpiredError") {
                return res.status(401).json({
                    success: false,
                    message: "Token expired. Please login again.",
                });
            }
            return res.status(401).json({
                success: false,
                message: "Invalid token. Please login again.",
            });
        }

        // 3. Get user from token
        const user = await User.findById(decoded.id).select("-password");

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "User not found. Token is invalid.",
            });
        }

        // 4. Check if user is active
        if (!user.isActive) {
            return res.status(403).json({
                success: false,
                message: "Your account has been deactivated. Please contact support.",
            });
        }

        // 5. Check if password changed after token was issued
        if (user.changedPasswordAfter(decoded.iat)) {
            return res.status(401).json({
                success: false,
                message: "Password recently changed. Please login again.",
            });
        }

        // 6. Grant access - attach user to request
        req.user = {
            id: user._id.toString(),
            email: user.email,
            role: user.role,
            department: user.department,
            fullName: user.fullName,
        };

        next();
    } catch (error) {
        logger.error(`Auth middleware error: ${error.message}`);
        return res.status(500).json({
            success: false,
            message: "Authentication failed",
            error: error.message,
        });
    }
};

/**
 * Restrict to specific roles
 * Usage: restrictTo('admin', 'department_staff')
 */
exports.restrictTo = (...roles) => {
    return (req, res, next) => {
        if (!roles.includes(req.user.role)) {
            return res.status(403).json({
                success: false,
                message: `Access denied. This action requires ${roles.join(
          " or "
        )} role.`,
            });
        }
        next();
    };
};

/**
 * Optional authentication - doesn't fail if no token
 */
exports.optionalAuth = async(req, res, next) => {
    try {
        let token;
        if (
            req.headers.authorization &&
            req.headers.authorization.startsWith("Bearer")
        ) {
            token = req.headers.authorization.split(" ")[1];
        }

        if (!token) {
            return next();
        }

        try {
            const decoded = jwt.verify(token, config.jwt.secret);
            const user = await User.findById(decoded.id).select("-password");

            if (user && user.isActive) {
                req.user = {
                    id: user._id.toString(),
                    email: user.email,
                    role: user.role,
                    department: user.department,
                    fullName: user.fullName,
                };
            }
        } catch (error) {
            // Silently fail for optional auth
            logger.warn(`Optional auth failed: ${error.message}`);
        }

        next();
    } catch (error) {
        logger.error(`Optional auth middleware error: ${error.message}`);
        next();
    }
};

/**
 * Require verified email
 */
exports.requireVerifiedEmail = async(req, res, next) => {
    try {
        const user = await User.findById(req.user.id);

        if (!user.isVerified) {
            return res.status(403).json({
                success: false,
                message: "Please verify your email to access this feature.",
            });
        }

        next();
    } catch (error) {
        logger.error(`Email verification check error: ${error.message}`);
        return res.status(500).json({
            success: false,
            message: "Verification check failed",
        });
    }
};

/**
 * Rate limiting for authentication routes
 */
const rateLimit = require("express-rate-limit");

exports.authRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5, // 5 requests
    message: {
        success: false,
        message: "Too many login attempts. Please try again after 15 minutes.",
    },
    standardHeaders: true,
    legacyHeaders: false,
});

/**
 * General API rate limiting
 */
exports.apiRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // 100 requests
    message: {
        success: false,
        message: "Too many requests. Please try again later.",
    },
    standardHeaders: true,
    legacyHeaders: false,
});