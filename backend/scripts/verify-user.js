// scripts/verify-user.js
// Quick script to manually verify a user account

const mongoose = require("mongoose");
require("dotenv").config();

// Connect to MongoDB
mongoose
    .connect(process.env.MONGODB_URI || "mongodb://localhost:27017/assist-now")
    .then(() => console.log("✅ Connected to MongoDB"))
    .catch((err) => {
        console.error("❌ MongoDB connection error:", err);
        process.exit(1);
    });

// Import User model
const User = require("../src/models/User");

async function verifyUser(email) {
    try {
        console.log("\n🔍 Looking for user:", email);

        const user = await User.findOne({ email });

        if (!user) {
            console.log("❌ User not found!");
            process.exit(1);
        }

        console.log("\n👤 User found:");
        console.log("   Name:", user.fullName);
        console.log("   Email:", user.email);
        console.log("   Role:", user.role);
        console.log("   Verified:", user.isVerified);
        console.log("   Active:", user.isActive);

        if (user.isVerified) {
            console.log("\n✅ User is already verified!");
        } else {
            console.log("\n⚙️  Verifying user...");

            user.isVerified = true;
            user.emailVerificationToken = undefined;
            user.emailVerificationExpires = undefined;

            await user.save({ validateBeforeSave: false });

            console.log("✅ User verified successfully!");
        }

        console.log("\n✅ Done! You can now login with this account.\n");
        process.exit(0);
    } catch (error) {
        console.error("\n❌ Error:", error.message);
        process.exit(1);
    }
}

// Get email from command line argument
const email = process.argv[2];

if (!email) {
    console.log("\n❌ Please provide an email address!");
    console.log("\nUsage:");
    console.log("  node scripts/verify-user.js your-email@example.com\n");
    process.exit(1);
}

verifyUser(email);