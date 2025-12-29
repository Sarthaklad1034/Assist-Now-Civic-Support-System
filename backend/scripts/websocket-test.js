// test/websocket-test.js
// Complete WebSocket test with user registration and verification

const io = require("socket.io-client");
const axios = require("axios");
const readline = require("readline");

const SERVER_URL = "http://localhost:5000";
const API_URL = "http://localhost:5000/api";

// Create readline interface for user input
const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
});

const question = (query) =>
    new Promise((resolve) => rl.question(query, resolve));

// ============================================
// USER CREDENTIALS (UPDATE THESE)
// ============================================
const TEST_USER = {
    fullName: "Test User",
    email: "test@example.com", // Change this
    phoneNumber: "9876543210", // Change this
    password: "Test@12345", // Change this
    address: {
        street: "123 Test Street",
        city: "Test City",
        state: "Test State",
        pincode: "123456",
        coordinates: {
            latitude: 21.1458,
            longitude: 79.0882,
        },
    },
};

// ============================================
// STEP 1: Register or Login
// ============================================

async function registerUser() {
    console.log("\n📝 Registering new user...");
    console.log("Email:", TEST_USER.email);

    try {
        const response = await axios.post(`${API_URL}/auth/register`, TEST_USER);

        if (response.data.success) {
            console.log("✅ Registration successful!");

            // In development mode, OTP is returned in response
            if (response.data.otp) {
                console.log("\n🔑 VERIFICATION OTP:", response.data.otp);
                console.log("(OTP is shown only in development mode)\n");
                return response.data.otp;
            } else {
                console.log("📧 Please check console logs for OTP");
                return null;
            }
        }
    } catch (error) {
        if (
            error.response &&
            error.response.data &&
            typeof error.response.data.message === "string" &&
            error.response.data.message.includes("already registered")
        ) {
            console.log("ℹ️  User already exists - will try to login");
            return null;
        }

        throw error;
    }
}

async function verifyEmail(otp) {
    console.log("\n✅ Verifying email with OTP:", otp);

    try {
        const response = await axios.post(`${API_URL}/auth/verify-email`, {
            email: TEST_USER.email,
            otp: otp,
        });

        if (response.data.success) {
            console.log("✅ Email verified successfully!");
            return true;
        }
    } catch (error) {
        console.error(
            "❌ Verification error:",
            (error.response && error.response.data && error.response.data.message) ||
            error.message
        );
        return false;
    }
}

async function loginUser() {
    console.log("\n🔐 Logging in...");

    try {
        const response = await axios.post(`${API_URL}/auth/login`, {
            identifier: TEST_USER.email,
            password: TEST_USER.password,
        });

        if (response.data.success) {
            console.log("✅ Login successful!");
            console.log("👤 User:", response.data.user.fullName);
            console.log("📧 Email:", response.data.user.email);
            console.log("🎭 Role:", response.data.user.role);
            console.log("✅ Verified:", response.data.user.isVerified);
            return response.data.accessToken;
        }
    } catch (error) {
        const errorMsg =
            (error.response && error.response.data && error.response.data.message) ||
            error.message;
        console.error("❌ Login error:", errorMsg);

        if (errorMsg.includes("not verified")) {
            console.log("\n⚠️  Your email is not verified!");
            console.log("Checking server logs for OTP...\n");
        }

        throw new Error(errorMsg);
    }
}

// ============================================
// STEP 2: Setup and Test WebSocket
// ============================================

async function testWebSocket(token) {
    console.log("\n🔌 Connecting to WebSocket...");

    const socket = io(SERVER_URL, {
        path: "/socket.io",
        transports: ["websocket", "polling"],
        auth: {
            token: token,
        },
        reconnection: true,
        reconnectionDelay: 1000,
        reconnectionAttempts: 5,
    });

    // ============================================
    // CONNECTION EVENTS
    // ============================================

    socket.on("connect", () => {
        console.log("\n✅ Connected to WebSocket!");
        console.log("🆔 Socket ID:", socket.id);
    });

    socket.on("connected", (data) => {
        console.log("\n📡 Server Connection Confirmation:");
        console.log("   User ID:", data.userId);
        console.log("   Username:", data.userName);
        console.log("   Role:", data.role);
        console.log("   Time:", new Date(data.serverTime).toLocaleString());
    });

    socket.on("disconnect", (reason) => {
        console.log("\n❌ Disconnected:", reason);
    });

    socket.on("connect_error", (error) => {
        console.error("\n❌ Connection error:", error.message);
    });

    // ============================================
    // NOTIFICATION EVENTS
    // ============================================

    socket.on("notification:new", (data) => {
        console.log("\n📬 NEW NOTIFICATION:");
        console.log("   Title:", data.notification.title);
        console.log("   Body:", data.notification.body);
        console.log("   Category:", data.notification.category);
        console.log("   Priority:", data.notification.priority);

        // Auto-acknowledge
        socket.emit("notification:ack", {
            notificationId: data.notification.id,
        });
    });

    socket.on("notification:ack:success", (data) => {
        console.log("✅ Notification acknowledged");
    });

    socket.on("notification:unreadCount", (data) => {
        console.log("\n📊 Unread notifications:", data.count);
    });

    socket.on("notification:markAllRead:success", (data) => {
        console.log("\n✅ Marked", data.count, "notifications as read");
    });

    // ============================================
    // PING/PONG
    // ============================================

    socket.on("pong", (data) => {
        console.log("\n🏓 Pong received - Connection healthy");
    });

    // ============================================
    // TEST SEQUENCE
    // ============================================

    setTimeout(() => {
        console.log("\n🏓 Sending ping...");
        socket.emit("ping");
    }, 2000);

    setTimeout(() => {
        console.log("\n📬 Getting pending notifications...");
        socket.emit("get:pending");
    }, 3000);

    setTimeout(() => {
        console.log("\n📊 Getting unread count...");
        socket.emit("notification:getUnreadCount");
    }, 4000);

    // ============================================
    // GRACEFUL SHUTDOWN
    // ============================================

    process.on("SIGINT", () => {
        console.log("\n\n👋 Closing connection...");
        socket.close();
        rl.close();
        process.exit(0);
    });

    console.log("\n✅ WebSocket test running!");
    console.log("💡 Press Ctrl+C to exit\n");
}

// ============================================
// MAIN FLOW
// ============================================

async function main() {
    console.log("=".repeat(70));
    console.log("WebSocket Connection Test - Assist Now");
    console.log("=".repeat(70));

    try {
        // Step 1: Try to register (or skip if exists)
        const otp = await registerUser();

        // Step 2: If OTP received, verify email
        if (otp) {
            const verified = await verifyEmail(otp);
            if (!verified) {
                console.log("\n❌ Email verification failed!");
                console.log(
                    "Please check server logs for OTP and run verification manually"
                );
                process.exit(1);
            }
        } else {
            // User might already exist - try login
            console.log("\nℹ️  User already exists or verification needed");
        }

        // Step 3: Login to get token
        let token;
        try {
            token = await loginUser();
        } catch (error) {
            console.log("\n⚠️  Cannot login - checking if verification is needed...");

            // Check if it's a verification issue
            if (
                error.message.includes("not verified") ||
                error.message.includes("verification")
            ) {
                console.log("\n📧 Your account needs to be verified first!");
                console.log("\nOptions:");
                console.log("1. Check your server console logs for the OTP");
                console.log("2. Or manually verify using this command:\n");
                console.log(`curl -X POST ${API_URL}/auth/verify-email \\`);
                console.log(`  -H "Content-Type: application/json" \\`);
                console.log(
                    `  -d '{"email":"${TEST_USER.email}","otp":"YOUR_OTP_HERE"}'`
                );
                console.log("\nAfter verification, run this script again.\n");
            }

            rl.close();
            process.exit(1);
        }

        // Step 4: Test WebSocket connection
        await testWebSocket(token);
    } catch (error) {
        console.error("\n❌ Test failed:", error.message);
        console.error("\nStack trace:", error.stack);
        rl.close();
        process.exit(1);
    }
}

// ============================================
// RUN
// ============================================

main();