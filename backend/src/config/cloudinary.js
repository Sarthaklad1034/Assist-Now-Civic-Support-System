// backend/src/config/cloudinary.js

const cloudinary = require("cloudinary").v2;
const logger = require("../utils/logger");

/**
 * Cloudinary Configuration
 * Handles media upload, storage, and CDN delivery
 */

// Configure Cloudinary with credentials
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

/**
 * Upload image to Cloudinary
 * @param {String} filePath - Path to the file or base64 string
 * @param {String} folder - Folder name in Cloudinary
 * @param {Object} options - Additional upload options
 * @returns {Promise<Object>} - Upload result with URL and public_id
 */
const uploadImage = async (filePath, folder = "complaints", options = {}) => {
  try {
    const defaultOptions = {
      folder: `assist-now/${folder}`,
      resource_type: "auto",
      quality: "auto:good",
      fetch_format: "auto",
      transformation: [
        { width: 1920, height: 1080, crop: "limit" },
        { quality: "auto:good" },
      ],
      ...options,
    };

    const result = await cloudinary.uploader.upload(filePath, defaultOptions);

    logger.info(`Image uploaded successfully: ${result.public_id}`);

    return {
      url: result.secure_url,
      publicId: result.public_id,
      format: result.format,
      width: result.width,
      height: result.height,
      size: result.bytes,
      createdAt: result.created_at,
    };
  } catch (error) {
    logger.error(`Cloudinary upload error: ${error.message}`);
    throw new Error(`Failed to upload image: ${error.message}`);
  }
};

/**
 * Upload multiple images to Cloudinary
 * @param {Array} filePaths - Array of file paths
 * @param {String} folder - Folder name in Cloudinary
 * @returns {Promise<Array>} - Array of upload results
 */
const uploadMultipleImages = async (filePaths, folder = "complaints") => {
  try {
    const uploadPromises = filePaths.map((filePath) =>
      uploadImage(filePath, folder)
    );
    const results = await Promise.all(uploadPromises);
    logger.info(`${results.length} images uploaded successfully`);
    return results;
  } catch (error) {
    logger.error(`Multiple upload error: ${error.message}`);
    throw new Error(`Failed to upload multiple images: ${error.message}`);
  }
};

/**
 * Delete image from Cloudinary
 * @param {String} publicId - Public ID of the image
 * @returns {Promise<Object>} - Deletion result
 */
const deleteImage = async (publicId) => {
  try {
    const result = await cloudinary.uploader.destroy(publicId);
    logger.info(`Image deleted successfully: ${publicId}`);
    return result;
  } catch (error) {
    logger.error(`Cloudinary delete error: ${error.message}`);
    throw new Error(`Failed to delete image: ${error.message}`);
  }
};

/**
 * Delete multiple images from Cloudinary
 * @param {Array} publicIds - Array of public IDs
 * @returns {Promise<Object>} - Deletion result
 */
const deleteMultipleImages = async (publicIds) => {
  try {
    const result = await cloudinary.api.delete_resources(publicIds);
    logger.info(`${publicIds.length} images deleted successfully`);
    return result;
  } catch (error) {
    logger.error(`Multiple delete error: ${error.message}`);
    throw new Error(`Failed to delete multiple images: ${error.message}`);
  }
};

/**
 * Get image details from Cloudinary
 * @param {String} publicId - Public ID of the image
 * @returns {Promise<Object>} - Image details
 */
const getImageDetails = async (publicId) => {
  try {
    const result = await cloudinary.api.resource(publicId);
    return result;
  } catch (error) {
    logger.error(`Get image details error: ${error.message}`);
    throw new Error(`Failed to get image details: ${error.message}`);
  }
};

/**
 * Generate optimized image URL with transformations
 * @param {String} publicId - Public ID of the image
 * @param {Object} transformations - Transformation options
 * @returns {String} - Optimized image URL
 */
const generateOptimizedUrl = (publicId, transformations = {}) => {
  try {
    const defaultTransformations = {
      quality: "auto",
      fetch_format: "auto",
      ...transformations,
    };

    return cloudinary.url(publicId, defaultTransformations);
  } catch (error) {
    logger.error(`Generate URL error: ${error.message}`);
    throw new Error(`Failed to generate optimized URL: ${error.message}`);
  }
};

/**
 * Verify Cloudinary configuration
 * @returns {Boolean} - Configuration status
 */
const verifyConfig = () => {
  try {
    const { cloud_name, api_key, api_secret } = cloudinary.config();

    if (!cloud_name || !api_key || !api_secret) {
      logger.error("Cloudinary configuration is incomplete");
      return false;
    }

    logger.info("✅ Cloudinary configuration verified");
    return true;
  } catch (error) {
    logger.error(`Cloudinary verification error: ${error.message}`);
    return false;
  }
};

module.exports = {
  cloudinary,
  uploadImage,
  uploadMultipleImages,
  deleteImage,
  deleteMultipleImages,
  getImageDetails,
  generateOptimizedUrl,
  verifyConfig,
};
