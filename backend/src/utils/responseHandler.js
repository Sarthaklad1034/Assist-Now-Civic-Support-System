// backend/src/utils/responseHandler.js

const logger = require("./logger");

/**
 * Standardized Response Handler
 * Provides consistent API response format across the application
 */

/**
 * Success Response
 * @param {Object} res - Express response object
 * @param {Object|null} data - Response data
 * @param {String} message - Success message
 * @param {Number} statusCode - HTTP status code (default: 200)
 * @returns {Object} JSON response
 */
const successResponse = (
  res,
  data = null,
  message = "Success",
  statusCode = 200
) => {
  const response = {
    success: true,
    message,
    statusCode,
    data,
    timestamp: new Date().toISOString(),
  };

  // Log success for certain status codes
  if (statusCode === 201) {
    logger.info({
      type: "response",
      status: "success",
      statusCode,
      message,
    });
  }

  return res.status(statusCode).json(response);
};

/**
 * Error Response
 * @param {Object} res - Express response object
 * @param {String} message - Error message
 * @param {Number} statusCode - HTTP status code (default: 500)
 * @param {Object} errors - Additional error details
 * @returns {Object} JSON response
 */
const errorResponse = (
  res,
  message = "Error occurred",
  statusCode = 500,
  errors = null
) => {
  const response = {
    success: false,
    message,
    statusCode,
    timestamp: new Date().toISOString(),
  };

  // Add errors only if provided
  if (errors) {
    response.errors = errors;
  }

  // Log error
  logger.error({
    type: "response",
    status: "error",
    statusCode,
    message,
    errors,
  });

  return res.status(statusCode).json(response);
};

/**
 * Created Response (201)
 * @param {Object} res - Express response object
 * @param {Object} data - Created resource data
 * @param {String} message - Success message
 * @returns {Object} JSON response
 */
const createdResponse = (
  res,
  data,
  message = "Resource created successfully"
) => {
  return successResponse(res, data, message, 201);
};

/**
 * No Content Response (204)
 * @param {Object} res - Express response object
 * @returns {Object} Empty response
 */
const noContentResponse = (res) => {
  logger.info({
    type: "response",
    status: "success",
    statusCode: 204,
    message: "No content",
  });

  return res.status(204).send();
};

/**
 * Bad Request Response (400)
 * @param {Object} res - Express response object
 * @param {String} message - Error message
 * @param {Object} errors - Validation errors
 * @returns {Object} JSON response
 */
const badRequestResponse = (res, message = "Bad request", errors = null) => {
  return errorResponse(res, message, 400, errors);
};

/**
 * Unauthorized Response (401)
 * @param {Object} res - Express response object
 * @param {String} message - Error message
 * @returns {Object} JSON response
 */
const unauthorizedResponse = (res, message = "Unauthorized access") => {
  return errorResponse(res, message, 401);
};

/**
 * Forbidden Response (403)
 * @param {Object} res - Express response object
 * @param {String} message - Error message
 * @returns {Object} JSON response
 */
const forbiddenResponse = (res, message = "Access forbidden") => {
  return errorResponse(res, message, 403);
};

/**
 * Not Found Response (404)
 * @param {Object} res - Express response object
 * @param {String} message - Error message
 * @returns {Object} JSON response
 */
const notFoundResponse = (res, message = "Resource not found") => {
  return errorResponse(res, message, 404);
};

/**
 * Conflict Response (409)
 * @param {Object} res - Express response object
 * @param {String} message - Error message
 * @returns {Object} JSON response
 */
const conflictResponse = (res, message = "Resource conflict") => {
  return errorResponse(res, message, 409);
};

/**
 * Unprocessable Entity Response (422)
 * @param {Object} res - Express response object
 * @param {String} message - Error message
 * @param {Object} errors - Validation errors
 * @returns {Object} JSON response
 */
const unprocessableEntityResponse = (
  res,
  message = "Validation failed",
  errors = null
) => {
  return errorResponse(res, message, 422, errors);
};

/**
 * Too Many Requests Response (429)
 * @param {Object} res - Express response object
 * @param {String} message - Error message
 * @returns {Object} JSON response
 */
const tooManyRequestsResponse = (
  res,
  message = "Too many requests. Please try again later."
) => {
  return errorResponse(res, message, 429);
};

/**
 * Internal Server Error Response (500)
 * @param {Object} res - Express response object
 * @param {String} message - Error message
 * @returns {Object} JSON response
 */
const internalServerErrorResponse = (
  res,
  message = "Internal server error"
) => {
  return errorResponse(res, message, 500);
};

/**
 * Service Unavailable Response (503)
 * @param {Object} res - Express response object
 * @param {String} message - Error message
 * @returns {Object} JSON response
 */
const serviceUnavailableResponse = (
  res,
  message = "Service temporarily unavailable"
) => {
  return errorResponse(res, message, 503);
};

/**
 * Paginated Response
 * @param {Object} res - Express response object
 * @param {Array} data - Array of items
 * @param {Object} pagination - Pagination metadata
 * @param {String} message - Success message
 * @returns {Object} JSON response
 */
const paginatedResponse = (
  res,
  data,
  pagination = {},
  message = "Data retrieved successfully"
) => {
  const response = {
    success: true,
    message,
    statusCode: 200,
    data,
    pagination: {
      total: pagination.total || 0,
      page: pagination.page || 1,
      limit: pagination.limit || 20,
      pages: pagination.pages || 1,
      hasNextPage: pagination.page < pagination.pages,
      hasPrevPage: pagination.page > 1,
    },
    timestamp: new Date().toISOString(),
  };

  return res.status(200).json(response);
};

/**
 * File Upload Success Response
 * @param {Object} res - Express response object
 * @param {Object} fileData - Uploaded file data
 * @param {String} message - Success message
 * @returns {Object} JSON response
 */
const fileUploadResponse = (
  res,
  fileData,
  message = "File uploaded successfully"
) => {
  logger.logFileUpload(
    fileData.userId || "unknown",
    fileData.fileType || "unknown",
    fileData.fileSize || 0,
    true,
    { url: fileData.url }
  );

  return successResponse(res, fileData, message, 201);
};

/**
 * Complaint Response with Tracking Info
 * @param {Object} res - Express response object
 * @param {Object} complaint - Complaint data
 * @param {String} message - Success message
 * @returns {Object} JSON response
 */
const complaintResponse = (
  res,
  complaint,
  message = "Complaint processed successfully"
) => {
  const response = {
    success: true,
    message,
    statusCode: 200,
    data: {
      complaint,
      tracking: {
        complaintId: complaint.complaintId,
        status: complaint.status,
        submittedAt: complaint.createdAt,
        expectedResolution:
          (complaint.sla && complaint.sla.expectedResolutionTime) || null,
      },
    },
    timestamp: new Date().toISOString(),
  };

  logger.logComplaint(
    "complaint_response",
    complaint.complaintId,
    (complaint.citizen && complaint.citizen.toString()) || "unknown"
  );

  return res.status(200).json(response);
};

/**
 * Statistics Response
 * @param {Object} res - Express response object
 * @param {Object} statistics - Statistics data
 * @param {String} message - Success message
 * @returns {Object} JSON response
 */
const statisticsResponse = (
  res,
  statistics,
  message = "Statistics retrieved successfully"
) => {
  return successResponse(res, { statistics }, message);
};

/**
 * Health Check Response
 * @param {Object} res - Express response object
 * @param {Object} health - Health check data
 * @returns {Object} JSON response
 */
const healthCheckResponse = (res, health = {}) => {
  const response = {
    success: true,
    message: "Service is healthy",
    statusCode: 200,
    data: {
      status: "UP",
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      environment: process.env.NODE_ENV || "development",
      ...health,
    },
  };

  return res.status(200).json(response);
};

/**
 * Custom Response
 * @param {Object} res - Express response object
 * @param {Number} statusCode - HTTP status code
 * @param {Boolean} success - Success flag
 * @param {String} message - Response message
 * @param {Object} data - Response data
 * @param {Object} meta - Additional metadata
 * @returns {Object} JSON response
 */
const customResponse = (
  res,
  statusCode,
  success,
  message,
  data = null,
  meta = {}
) => {
  const response = {
    success,
    message,
    statusCode,
    data,
    ...meta,
    timestamp: new Date().toISOString(),
  };

  // Log based on success/failure
  if (success) {
    logger.info({
      type: "response",
      status: "custom_success",
      statusCode,
      message,
    });
  } else {
    logger.error({
      type: "response",
      status: "custom_error",
      statusCode,
      message,
    });
  }

  return res.status(statusCode).json(response);
};

/**
 * API Response Wrapper
 * Wraps async controllers to handle responses
 */
const responseWrapper = (handler) => async (req, res, next) => {
  try {
    const result = await handler(req, res, next);

    // If handler already sent response, return
    if (res.headersSent) {
      return;
    }

    // If result is undefined or null, handler should have sent response
    if (result === undefined || result === null) {
      return;
    }

    // Send success response with result
    return successResponse(res, result);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  // Standard responses
  successResponse,
  errorResponse,
  createdResponse,
  noContentResponse,

  // HTTP error responses
  badRequestResponse,
  unauthorizedResponse,
  forbiddenResponse,
  notFoundResponse,
  conflictResponse,
  unprocessableEntityResponse,
  tooManyRequestsResponse,
  internalServerErrorResponse,
  serviceUnavailableResponse,

  // Special responses
  paginatedResponse,
  fileUploadResponse,
  complaintResponse,
  statisticsResponse,
  healthCheckResponse,
  customResponse,

  // Wrapper
  responseWrapper,
};
