// backend/src/controllers/authController.js
// FIXED VERSION WITH PROPER FCM TOKEN HANDLING

const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const emailService = require("../services/emailService");
const logger = require("../utils/logger");
const { config } = require("../config/env");
const { successResponse, errorResponse } = require("../utils/responseHandler");

// Utility function to send JWT token response
const sendTokenResponse = async(
    user,
    statusCode,
    res,
    fcmToken,
    deviceType
) => {
    try {
        // Generate JWTs
        const accessToken = user.getSignedJwtToken();
        const refreshToken = user.getSignedRefreshToken();

        // ✅ FIX: Add FCM token if provided (with proper structure)
        if (fcmToken) {
            logger.info(`📱 Adding FCM token for user: ${user.email}`);
            user.addFCMToken(fcmToken, deviceType || "android");
            await user.save({ validateBeforeSave: false });
            logger.info(`✅ FCM token saved successfully`);
        }

        // Update last login
        user.lastLogin = new Date();
        await user.save({ validateBeforeSave: false });

        // Prepare cookie options
        const cookieOptions = {
            expires: new Date(
                Date.now() + config.jwt.cookieExpire * 24 * 60 * 60 * 1000
            ),
            httpOnly: true,
            secure: config.environment === "production",
            sameSite: "Lax",
        };

        // Get safe user object
        const safeUser = user.toSafeObject();

        // Send the response
        res
            .status(statusCode)
            .cookie("token", accessToken, cookieOptions)
            .json({
                success: true,
                message: "Authentication successful",
                accessToken,
                refreshToken,
                user: {
                    ...safeUser,
                    // ✅ Include FCM token status in response
                    hasFCMToken: user.fcmTokens && user.fcmTokens.length > 0,
                    activeFCMTokens: user.fcmTokens ? user.fcmTokens.length : 0,
                },
            });
    } catch (error) {
        logger.error(`Error in sendTokenResponse: ${error.message}`);
        throw error;
    }
};

/**
 * @route   POST /api/auth/register
 */
exports.register = async(req, res, next) => {
    console.log("=== REGISTER START ===");
    logger.info("Register attempt started");

    try {
        const {
            fullName,
            email,
            phoneNumber,
            password,
            address,
            role,
            department,
            designation,
            fcmToken, // ✅ ADD: Accept FCM token during registration
            deviceType, // ✅ ADD: Accept device type
        } = req.body;

        console.log("1. Data received", { email, role, hasFCMToken: !!fcmToken });

        // Check existing user
        const existingUser = await User.findOne({
            $or: [{ email }, { phoneNumber }],
        });

        if (existingUser) {
            if (existingUser.email === email) {
                return errorResponse(res, "Email already registered", 400);
            }
            if (existingUser.phoneNumber === phoneNumber) {
                return errorResponse(res, "Phone number already registered", 400);
            }
        }

        // Role handling logic
        let userRole = "citizen";
        let userDepartment = undefined;
        let userDesignation = undefined;

        if (role && ["department_staff", "admin"].includes(role)) {
            if (role === "admin") {
                userRole = "admin";
                userDesignation = designation || "Administrator";
                logger.info(`Creating admin user: ${email}`);
            } else if (role === "department_staff") {
                if (!department) {
                    return errorResponse(
                        res,
                        "Department is required for department_staff role",
                        400
                    );
                }

                const Department = require("../models/Department");
                const dept = await Department.findById(department);

                if (!dept) {
                    return errorResponse(res, "Invalid department ID", 400);
                }

                userRole = "department_staff";
                userDepartment = department;
                userDesignation = designation || "Staff";

                logger.info(
                    `Creating staff user: ${email} for department: ${dept.name}`
                );
            }
        }

        console.log("4. Creating new user with role:", userRole);

        // Create user
        const user = new User({
            fullName,
            email,
            phoneNumber,
            password,
            address,
            role: userRole,
            department: userDepartment,
            designation: userDesignation,
        });

        // ✅ FIX: Add FCM token during registration if provided
        if (fcmToken) {
            logger.info(`📱 Registering FCM token during signup`);
            user.addFCMToken(fcmToken, deviceType || "android");
        }

        console.log("5. Generating verification token");
        const verificationToken = user.generateEmailVerificationToken();

        console.log("6. Saving user to database");
        await user.save();

        // Add staff to department (only for department_staff)
        if (userRole === "department_staff" && userDepartment) {
            const Department = require("../models/Department");
            const dept = await Department.findById(userDepartment);
            if (dept && dept.addStaff) {
                dept.addStaff(user._id);
                await dept.save();
                logger.info(`Added user to department: ${dept.name}`);
            }
        }

        logger.info(`New user registered: ${user.email} with role: ${user.role}`);

        // Send verification email
        console.log("7. Attempting to send verification email...");
        try {
            await emailService.sendVerificationEmail(
                user.email,
                verificationToken,
                user.fullName
            );
            console.log("✅ Verification email sent successfully");
        } catch (emailError) {
            console.error("⚠️ Email sending failed:", emailError.message);
            logger.error(`Email sending failed: ${emailError.message}`);
        }

        // Success response
        return successResponse(
            res, {
                message: "Registration successful. Please check your email for the verification code.",
                user: {
                    ...user.toSafeObject(),
                    hasFCMToken: user.fcmTokens && user.fcmTokens.length > 0,
                },
                ...(config.server.isDevelopment && {
                    otp: verificationToken,
                    note: "OTP included for development testing only",
                }),
            },
            201
        );
    } catch (error) {
        console.log("❌ REGISTRATION ERROR:", error.message);
        logger.error(`Registration error: ${error.message}`);
        next(error);
    }
};

/**
 * @route   POST /api/auth/login
 */
exports.login = async(req, res, next) => {
    try {
        const { identifier, password, fcmToken, deviceType } = req.body;

        if (!identifier || !password) {
            return errorResponse(res, "Please provide email/phone and password", 400);
        }

        logger.info(`Login attempt for: ${identifier}`);

        // 1. Find user by email or phone. Select '+password' to retrieve the hash.
        const user = await User.findByCredentials(identifier);

        if (!user) {
            logger.warn(`Login failed - user not found: ${identifier}`);
            return errorResponse(res, "Invalid credentials", 401);
        }

        // Check if user is active
        if (!user.isActive) {
            logger.warn(`Login failed - inactive user: ${user.email}`);
            return errorResponse(
                res,
                "Account is deactivated. Contact support.",
                403
            );
        }

        // 2. Check if password matches
        const isMatch = await user.comparePassword(password);

        if (!isMatch) {
            logger.warn(`Login failed - incorrect password: ${user.email}`);
            return errorResponse(res, "Invalid credentials", 401);
        }

        // ✅ LOG: Show FCM token info
        logger.info(
            `✅ Login successful for: ${user.email}, FCM Token: ${
        fcmToken ? "Provided" : "Not provided"
      }`
        );

        // 3. Send successful response with token and FCM registration
        await sendTokenResponse(user, 200, res, fcmToken, deviceType);
    } catch (error) {
        logger.error(`Login error: ${error.message}`);
        next(error);
    }
};

/**
 * @route   POST /api/auth/verify-email
 */
exports.verifyEmail = async(req, res, next) => {
    try {
        const { email, otp } = req.body;

        const user = await User.findOne({ email }).select(
            "+emailVerificationToken +emailVerificationExpires"
        );

        if (!user) {
            return errorResponse(res, "User not found", 404);
        }

        if (user.isVerified) {
            return errorResponse(res, "Email is already verified", 400);
        }

        // 1. Check if token expired
        if (user.emailVerificationExpires < Date.now()) {
            return errorResponse(
                res,
                "Verification code expired. Please request a new one.",
                400
            );
        }

        // 2. Compare token (OTP)
        const isMatch = await bcrypt.compare(otp, user.emailVerificationToken);

        if (!isMatch) {
            return errorResponse(res, "Invalid verification code", 400);
        }

        // 3. Verification successful
        user.isVerified = true;
        user.emailVerificationToken = undefined;
        user.emailVerificationExpires = undefined;

        await user.save({ validateBeforeSave: false });

        logger.info(`User email verified: ${user.email}`);
        return successResponse(res, {
            message: "Email verified successfully. You can now log in.",
        });
    } catch (error) {
        logger.error(`Email verification error: ${error.message}`);
        next(error);
    }
};

/**
 * @route   POST /api/auth/resend-verification
 */
exports.resendVerification = async(req, res, next) => {
    try {
        const { email } = req.body;

        const user = await User.findOne({ email });

        if (!user) {
            return errorResponse(res, "User not found", 404);
        }

        if (user.isVerified) {
            return errorResponse(res, "Email is already verified", 400);
        }

        // Generate a new token
        const verificationToken = user.generateEmailVerificationToken();
        await user.save({ validateBeforeSave: false });

        // Send new email
        await emailService.sendVerificationEmail(
            user.email,
            verificationToken,
            user.fullName
        );

        logger.info(`New verification email sent to ${user.email}`);
        return successResponse(res, {
            message: "New verification code sent to your email.",
        });
    } catch (error) {
        logger.error(`Resend verification error: ${error.message}`);
        next(error);
    }
};

/**
 * @route   POST /api/auth/forgot-password
 */
exports.forgotPassword = async(req, res, next) => {
    try {
        const { email } = req.body;

        const user = await User.findOne({ email });

        if (!user) {
            return errorResponse(res, "User with that email not found", 404);
        }

        // Generate password reset token
        const resetToken = user.generatePasswordResetToken();
        await user.save({ validateBeforeSave: false });

        // Send reset email
        await emailService.sendPasswordResetEmail(
            user.email,
            resetToken,
            user.fullName
        );
        logger.info(`Password reset OTP sent to ${user.email}`);

        return successResponse(res, {
            message: "Password reset OTP sent to your email. It is valid for 10 minutes.",
        });
    } catch (error) {
        logger.error(`Forgot password error: ${error.message}`);
        next(error);
    }
};

/**
 * @route   POST /api/auth/reset-password
 */
exports.resetPassword = async(req, res, next) => {
    try {
        const { email, otp, newPassword } = req.body;

        const user = await User.findOne({ email }).select(
            "+passwordResetToken +passwordResetExpires +password"
        );

        if (!user) {
            return errorResponse(res, "Invalid reset request or user not found", 400);
        }

        // 1. Check if token expired
        if (user.passwordResetExpires < Date.now()) {
            return errorResponse(res, "Password reset OTP has expired", 400);
        }

        // 2. Compare token (OTP)
        const isMatch = await bcrypt.compare(otp, user.passwordResetToken);

        if (!isMatch) {
            return errorResponse(res, "Invalid password reset OTP", 400);
        }

        // 3. Reset password
        user.password = newPassword;
        user.passwordResetToken = undefined;
        user.passwordResetExpires = undefined;

        await user.save();

        logger.info(`Password successfully reset for ${user.email}`);

        return successResponse(res, {
            message: "Password reset successful. Please log in with your new password.",
        });
    } catch (error) {
        logger.error(`Reset password error: ${error.message}`);
        next(error);
    }
};

/**
 * @route   POST /api/auth/change-password
 */
exports.changePassword = async(req, res, next) => {
    try {
        const { currentPassword, newPassword } = req.body;

        const user = await User.findById(req.user.id).select("+password");

        if (!user) {
            return errorResponse(res, "User not found", 404);
        }

        const isMatch = await user.comparePassword(currentPassword);

        if (!isMatch) {
            return errorResponse(res, "Current password is incorrect", 401);
        }

        user.password = newPassword;
        await user.save();

        logger.info(`User password changed: ${user.email}`);

        return successResponse(res, {
            message: "Password changed successfully. You will need to log in again.",
        });
    } catch (error) {
        logger.error(`Change password error: ${error.message}`);
        next(error);
    }
};

/**
 * @route   POST /api/auth/logout
 */
exports.logout = async(req, res) => {
    try {
        const { fcmToken } = req.body;

        // ✅ FIX: Properly remove FCM token on logout
        if (fcmToken) {
            const user = await User.findById(req.user.id);
            if (user) {
                logger.info(`📱 Removing FCM token on logout for: ${user.email}`);
                user.removeFCMToken(fcmToken);
                await user.save({ validateBeforeSave: false });
                logger.info(`✅ FCM token removed successfully`);
            }
        }

        logger.info(`User logged out: ${req.user.email}`);

        return res
            .status(200)
            .cookie("token", "none", {
                expires: new Date(Date.now() + 10 * 1000),
                httpOnly: true,
                secure: config.environment === "production",
                sameSite: "Lax",
            })
            .json({
                success: true,
                message: "Logged out successfully",
            });
    } catch (error) {
        logger.error(`Logout error: ${error.message}`);
        return errorResponse(res, "Logout failed", 500);
    }
};

/**
 * @route   POST /api/auth/refresh-token
 */
exports.refreshToken = async(req, res, next) => {
    try {
        const { refreshToken } = req.body;

        if (!refreshToken) {
            return errorResponse(res, "Refresh token is missing", 400);
        }

        const decoded = jwt.verify(refreshToken, config.jwt.refreshSecret);

        const user = await User.findById(decoded.id);

        if (!user) {
            return errorResponse(res, "Invalid refresh token", 401);
        }

        const accessToken = user.getSignedJwtToken();
        const cookieOptions = {
            expires: new Date(
                Date.now() + config.jwt.cookieExpire * 24 * 60 * 60 * 1000
            ),
            httpOnly: true,
            secure: config.environment === "production",
            sameSite: "Lax",
        };

        return res.status(200).cookie("token", accessToken, cookieOptions).json({
            success: true,
            accessToken,
            user: user.toSafeObject(),
            message: "Access token refreshed successfully",
        });
    } catch (error) {
        if (
            error.name === "TokenExpiredError" ||
            error.name === "JsonWebTokenError"
        ) {
            logger.warn(`Refresh token expired or invalid: ${error.message}`);
            return errorResponse(
                res,
                "Refresh token expired or invalid. Please log in again.",
                401
            );
        }
        logger.error(`Refresh token error: ${error.message}`);
        next(error);
    }
};

/**
 * @route   GET /api/auth/me
 */
exports.getMe = async(req, res, next) => {
    try {
        const user = await User.findById(req.user.id).populate(
            "department",
            "name code"
        );

        if (!user) {
            return errorResponse(res, "User not found", 404);
        }

        const safeUser = user.toSafeObject();

        return successResponse(res, {
            user: {
                ...safeUser,
                // ✅ Include FCM token info
                hasFCMToken: user.fcmTokens && user.fcmTokens.length > 0,
                activeFCMTokens: user.getActiveFCMTokens().length,
            },
        });
    } catch (error) {
        logger.error(`Get user details error: ${error.message}`);
        next(error);
    }
};