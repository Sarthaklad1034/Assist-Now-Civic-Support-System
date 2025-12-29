// backend/src/middleware/uploadMiddleware.js

const multer = require("multer");
const cloudinary = require("../config/cloudinary");
const { errorResponse } = require("../utils/responseHandler");
const logger = require("../utils/logger");

/**
 * Upload Middleware
 * Handles file uploads using Multer and Cloudinary
 */

// Multer storage configuration (memory storage for Cloudinary)
const storage = multer.memoryStorage();

// File filter for images
const imageFilter = (req, file, cb) => {
  // Accept only image files
  if (file.mimetype.startsWith("image/")) {
    cb(null, true);
  } else {
    cb(new Error("Only image files are allowed!"), false);
  }
};

// File filter for audio
const audioFilter = (req, file, cb) => {
  // Accept only audio files
  if (file.mimetype.startsWith("audio/")) {
    cb(null, true);
  } else {
    cb(new Error("Only audio files are allowed!"), false);
  }
};

// Multer upload configuration for images
const uploadImage = multer({
  storage: storage,
  fileFilter: imageFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
});

// Multer upload configuration for audio
const uploadAudio = multer({
  storage: storage,
  fileFilter: audioFilter,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
});

/**
 * Upload images to Cloudinary
 * Used for complaint images (multiple)
 */
exports.uploadImages = async (req, res, next) => {
  try {
    // Use multer to handle file upload
    uploadImage.array("images", 5)(req, res, async (err) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          if (err.code === "LIMIT_FILE_SIZE") {
            return errorResponse(
              res,
              "File size too large. Maximum 5MB allowed.",
              400
            );
          }
          if (err.code === "LIMIT_FILE_COUNT") {
            return errorResponse(
              res,
              "Too many files. Maximum 5 images allowed.",
              400
            );
          }
        }
        return errorResponse(res, err.message, 400);
      }

      // If no files uploaded, continue
      if (!req.files || req.files.length === 0) {
        return next();
      }

      try {
        // Upload each file to Cloudinary
        const uploadPromises = req.files.map((file) => {
          return new Promise((resolve, reject) => {
            const uploadStream = cloudinary.uploader.upload_stream(
              {
                folder: "assist-now/complaints",
                resource_type: "image",
                transformation: [
                  { width: 1200, height: 1200, crop: "limit" },
                  { quality: "auto:good" },
                ],
              },
              (error, result) => {
                if (error) {
                  reject(error);
                } else {
                  resolve({
                    url: result.secure_url,
                    publicId: result.public_id,
                  });
                }
              }
            );

            uploadStream.end(file.buffer);
          });
        });

        const uploadedImages = await Promise.all(uploadPromises);

        // Add uploaded images to request body
        req.body.images = uploadedImages;

        logger.info(
          `✅ Uploaded ${uploadedImages.length} images to Cloudinary`
        );

        next();
      } catch (uploadError) {
        logger.error(`Cloudinary upload error: ${uploadError.message}`);
        return errorResponse(res, "Failed to upload images", 500);
      }
    });
  } catch (error) {
    logger.error(`Upload middleware error: ${error.message}`);
    return errorResponse(res, "File upload failed", 500);
  }
};

/**
 * Upload single profile image to Cloudinary
 */
exports.uploadProfileImage = async (req, res, next) => {
  try {
    uploadImage.single("profileImage")(req, res, async (err) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          if (err.code === "LIMIT_FILE_SIZE") {
            return errorResponse(
              res,
              "File size too large. Maximum 5MB allowed.",
              400
            );
          }
        }
        return errorResponse(res, err.message, 400);
      }

      // If no file uploaded, continue
      if (!req.file) {
        return next();
      }

      try {
        // Upload to Cloudinary
        const uploadStream = cloudinary.uploader.upload_stream(
          {
            folder: "assist-now/profiles",
            resource_type: "image",
            transformation: [
              { width: 500, height: 500, crop: "fill", gravity: "face" },
              { quality: "auto:good" },
            ],
          },
          (error, result) => {
            if (error) {
              logger.error(`Cloudinary upload error: ${error.message}`);
              return errorResponse(res, "Failed to upload profile image", 500);
            }

            // Add uploaded image to request body
            req.body.profileImage = {
              url: result.secure_url,
              publicId: result.public_id,
            };

            logger.info(`✅ Uploaded profile image to Cloudinary`);

            next();
          }
        );

        uploadStream.end(req.file.buffer);
      } catch (uploadError) {
        logger.error(`Cloudinary upload error: ${uploadError.message}`);
        return errorResponse(res, "Failed to upload profile image", 500);
      }
    });
  } catch (error) {
    logger.error(`Upload middleware error: ${error.message}`);
    return errorResponse(res, "File upload failed", 500);
  }
};

/**
 * Upload voice note to Cloudinary
 */
exports.uploadVoiceNote = async (req, res, next) => {
  try {
    uploadAudio.single("voiceNote")(req, res, async (err) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          if (err.code === "LIMIT_FILE_SIZE") {
            return errorResponse(
              res,
              "File size too large. Maximum 10MB allowed.",
              400
            );
          }
        }
        return errorResponse(res, err.message, 400);
      }

      // If no file uploaded, continue
      if (!req.file) {
        return next();
      }

      try {
        // Upload to Cloudinary
        const uploadStream = cloudinary.uploader.upload_stream(
          {
            folder: "assist-now/voice-notes",
            resource_type: "video", // Cloudinary uses 'video' for audio files
            format: "mp3",
          },
          (error, result) => {
            if (error) {
              logger.error(`Cloudinary upload error: ${error.message}`);
              return errorResponse(res, "Failed to upload voice note", 500);
            }

            // Add uploaded audio to request body
            req.body.voiceNote = {
              url: result.secure_url,
              publicId: result.public_id,
              duration: result.duration,
            };

            logger.info(`✅ Uploaded voice note to Cloudinary`);

            next();
          }
        );

        uploadStream.end(req.file.buffer);
      } catch (uploadError) {
        logger.error(`Cloudinary upload error: ${uploadError.message}`);
        return errorResponse(res, "Failed to upload voice note", 500);
      }
    });
  } catch (error) {
    logger.error(`Upload middleware error: ${error.message}`);
    return errorResponse(res, "File upload failed", 500);
  }
};

/**
 * Delete image from Cloudinary
 * @param {String} publicId - Cloudinary public ID
 */
exports.deleteImage = async (publicId) => {
  try {
    const result = await cloudinary.uploader.destroy(publicId);

    if (result.result === "ok") {
      logger.info(`✅ Deleted image from Cloudinary: ${publicId}`);
      return true;
    } else {
      logger.warn(`⚠️ Failed to delete image: ${publicId}`);
      return false;
    }
  } catch (error) {
    logger.error(`Delete image error: ${error.message}`);
    return false;
  }
};

/**
 * Delete multiple images from Cloudinary
 * @param {Array} publicIds - Array of Cloudinary public IDs
 */
exports.deleteMultipleImages = async (publicIds) => {
  try {
    const result = await cloudinary.api.delete_resources(publicIds);

    logger.info(`✅ Deleted ${publicIds.length} images from Cloudinary`);
    return result;
  } catch (error) {
    logger.error(`Delete multiple images error: ${error.message}`);
    return null;
  }
};
