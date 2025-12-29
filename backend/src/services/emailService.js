// // backend/src/services/emailService.js

// /**
//  * Email Service (Stub)
//  * Since we're using Firebase for notifications, this is a no-op stub
//  * to prevent import errors in existing code.
//  *
//  * All notification functionality is handled by pushNotificationService.js
//  */

// const logger = require("../utils/logger");

// /**
//  * Send welcome email (disabled - using Firebase instead)
//  */
// const sendWelcomeEmail = async (user) => {
//   logger.info(
//     `Email service disabled - Would send welcome email to ${user.email}`
//   );
//   return { success: true, message: "Email service disabled" };
// };

// /**
//  * Send password reset email (disabled - using Firebase instead)
//  */
// const sendPasswordResetEmail = async (user, resetToken) => {
//   logger.info(
//     `Email service disabled - Would send password reset to ${user.email}`
//   );
//   return { success: true, message: "Email service disabled" };
// };

// /**
//  * Send verification email (disabled - using Firebase instead)
//  */
// const sendVerificationEmail = async (user, verificationToken) => {
//   logger.info(
//     `Email service disabled - Would send verification email to ${user.email}`
//   );
//   return { success: true, message: "Email service disabled" };
// };

// /**
//  * Send complaint confirmation email (disabled - using Firebase instead)
//  */
// const sendComplaintConfirmationEmail = async (user, complaint) => {
//   logger.info(
//     `Email service disabled - Would send complaint confirmation to ${user.email}`
//   );
//   return { success: true, message: "Email service disabled" };
// };

// /**
//  * Send complaint status update email (disabled - using Firebase instead)
//  */
// const sendComplaintStatusEmail = async (user, complaint) => {
//   logger.info(
//     `Email service disabled - Would send status update to ${user.email}`
//   );
//   return { success: true, message: "Email service disabled" };
// };

// /**
//  * Send generic notification email (disabled - using Firebase instead)
//  */
// const sendNotificationEmail = async (to, subject, text, html) => {
//   logger.info(`Email service disabled - Would send email to ${to}`);
//   return { success: true, message: "Email service disabled" };
// };

// module.exports = {
//   sendWelcomeEmail,
//   sendPasswordResetEmail,
//   sendVerificationEmail,
//   sendComplaintConfirmationEmail,
//   sendComplaintStatusEmail,
//   sendNotificationEmail,
// };

// backend/src/services/emailService.js

const nodemailer = require("nodemailer");
const { config } = require("../config/env");
const logger = require("../utils/logger");

// Email transporter (will be null if not configured)
let transporter = null;

/**
 * Initialize email transporter
 */
const initializeTransporter = () => {
    try {
        // Check if email is configured
        if (!config.email || !config.email.host) {
            console.log(
                "⚠️  Email service not configured - using console logging for OTPs"
            );
            return null;
        }

        transporter = nodemailer.createTransport({
            host: config.email.host,
            port: config.email.port,
            secure: config.email.secure,
            auth: {
                user: config.email.user,
                pass: config.email.password,
            },
        });

        console.log("✅ Email transporter initialized");
        return transporter;
    } catch (error) {
        console.error("❌ Email transporter initialization failed:", error.message);
        return null;
    }
};

// Initialize on load
transporter = initializeTransporter();

/**
 * Send verification email with OTP
 */
const sendVerificationEmail = async(email, otp, fullName) => {
    try {
        console.log(`\n${"=".repeat(70)}`);
        console.log("📧 EMAIL VERIFICATION OTP");
        console.log("=".repeat(70));
        console.log(`To: ${email}`);
        console.log(`Name: ${fullName}`);
        console.log(`OTP: ${otp}`);
        console.log(`Valid for: 10 minutes`);
        console.log("=".repeat(70) + "\n");

        logger.info(`Verification OTP for ${email}: ${otp}`);

        // If no transporter, just log
        if (!transporter) {
            return { success: true, mode: "console" };
        }

        // Send actual email
        const mailOptions = {
            from: `"${config.email.fromName}" <${config.email.fromEmail}>`,
            to: email,
            subject: "Verify Your Email - Assist Now",
            html: `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); 
                     color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
            .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
            .otp-box { background: white; border: 2px dashed #667eea; padding: 20px; 
                      text-align: center; margin: 20px 0; border-radius: 8px; }
            .otp-code { font-size: 36px; font-weight: bold; color: #667eea; 
                       letter-spacing: 10px; font-family: 'Courier New', monospace; }
            .footer { text-align: center; margin-top: 20px; font-size: 12px; color: #666; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>📧 Email Verification</h1>
            </div>
            <div class="content">
              <h2>Hello ${fullName}!</h2>
              <p>Welcome to <strong>Assist Now - Civic Support System</strong>.</p>
              <p>Please use the following OTP to verify your email address:</p>
              
              <div class="otp-box">
                <div class="otp-code">${otp}</div>
              </div>
              
              <p><strong>⏰ This OTP is valid for 10 minutes.</strong></p>
              <p>If you didn't request this verification, please ignore this email.</p>
              
              <hr style="margin: 20px 0; border: none; border-top: 1px solid #ddd;">
              <p style="font-size: 12px; color: #666;">
                This is an automated email. Please do not reply to this message.
              </p>
            </div>
            <div class="footer">
              <p>&copy; 2025 Assist Now. All rights reserved.</p>
            </div>
          </div>
        </body>
        </html>
      `,
            text: `Hello ${fullName},

Welcome to Assist Now - Civic Support System!

Your email verification OTP is: ${otp}

This OTP is valid for 10 minutes.

If you didn't request this verification, please ignore this email.

Best regards,
Assist Now Team`,
        };

        const info = await transporter.sendMail(mailOptions);
        console.log("✅ Verification email sent:", info.messageId);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        console.error("❌ Email sending error:", error.message);
        logger.error(`Email sending error: ${error.message}`);
        // Don't throw - just log the error
        return { success: false, error: error.message };
    }
};

/**
 * Send password reset email with OTP
 */
const sendPasswordResetEmail = async(email, otp, fullName) => {
    try {
        console.log(`\n${"=".repeat(70)}`);
        console.log("🔐 PASSWORD RESET OTP");
        console.log("=".repeat(70));
        console.log(`To: ${email}`);
        console.log(`Name: ${fullName}`);
        console.log(`OTP: ${otp}`);
        console.log(`Valid for: 10 minutes`);
        console.log("=".repeat(70) + "\n");

        logger.info(`Password reset OTP for ${email}: ${otp}`);

        // If no transporter, just log
        if (!transporter) {
            return { success: true, mode: "console" };
        }

        // Send actual email
        const mailOptions = {
            from: `"${config.email.fromName}" <${config.email.fromEmail}>`,
            to: email,
            subject: "Password Reset Request - Assist Now",
            html: `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%); 
                     color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
            .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
            .otp-box { background: white; border: 2px dashed #f5576c; padding: 20px; 
                      text-align: center; margin: 20px 0; border-radius: 8px; }
            .otp-code { font-size: 36px; font-weight: bold; color: #f5576c; 
                       letter-spacing: 10px; font-family: 'Courier New', monospace; }
            .warning { background: #fff3cd; padding: 15px; border-left: 4px solid #ffc107; 
                      margin: 20px 0; border-radius: 4px; }
            .footer { text-align: center; margin-top: 20px; font-size: 12px; color: #666; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>🔐 Password Reset</h1>
            </div>
            <div class="content">
              <h2>Hello ${fullName}!</h2>
              <p>We received a request to reset your password.</p>
              <p>Use the following OTP to reset your password:</p>
              
              <div class="otp-box">
                <div class="otp-code">${otp}</div>
              </div>
              
              <p><strong>⏰ This OTP is valid for 10 minutes.</strong></p>
              
              <div class="warning">
                <strong>⚠️ Security Alert:</strong><br>
                If you didn't request a password reset, please ignore this email 
                and ensure your account is secure.
              </div>
            </div>
            <div class="footer">
              <p>&copy; 2025 Assist Now. All rights reserved.</p>
            </div>
          </div>
        </body>
        </html>
      `,
            text: `Hello ${fullName},

We received a request to reset your password.

Your password reset OTP is: ${otp}

This OTP is valid for 10 minutes.

⚠️ Security Alert: If you didn't request a password reset, please ignore this email.

Best regards,
Assist Now Team`,
        };

        const info = await transporter.sendMail(mailOptions);
        console.log("✅ Password reset email sent:", info.messageId);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        console.error("❌ Email sending error:", error.message);
        logger.error(`Email sending error: ${error.message}`);
        return { success: false, error: error.message };
    }
};

module.exports = {
    sendVerificationEmail,
    sendPasswordResetEmail,
};