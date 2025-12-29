// backend/src/config/firebase.js
// STUB VERSION - Firebase disabled, push notifications via WebSocket only

const logger = require("../utils/logger");

/**
 * Firebase Configuration (DISABLED)
 * This is a stub file - push notifications work via WebSocket instead
 */

let firebaseInitialized = false;

/**
 * Verify Firebase configuration
 * @returns {Boolean} - Always returns false (Firebase disabled)
 */
const verifyFirebaseConfig = () => {
    return false; // Firebase intentionally disabled
};

/**
 * Initialize Firebase (No-op)
 * @returns {Boolean} - Always returns false
 */
const initializeFirebase = () => {
    logger.info("Firebase is disabled - using WebSocket for notifications");
    firebaseInitialized = false;
    return false;
};

/**
 * Get Firebase Admin instance (No-op)
 * @returns {null}
 */
const getFirebaseAdmin = () => {
    return null;
};

/**
 * Check if Firebase is initialized
 * @returns {Boolean} - Always returns false
 */
const isFirebaseInitialized = () => {
    return false;
};

module.exports = {
    verifyFirebaseConfig,
    initializeFirebase,
    getFirebaseAdmin,
    isFirebaseInitialized,
};