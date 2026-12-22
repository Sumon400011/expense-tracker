import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDb } from "@/lib/db";
import { User } from "@/models/User";
import { Category } from "@/models/Category";

async function seed() {
  await connectDb();
  const email = process.env.SEED_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_PASSWORD;
  if (!email || !password || password.length < 10) {
    throw new Error("Set SEED_EMAIL and SEED_PASSWORD (10+ characters) before seeding.");
  }
  const existing = await User.findOne({ email });
  if (existing) {
    console.log("Seed user already exists.");
    await mongoose.disconnect();
    return;
  }
  const passwordHash = await bcrypt.hash(password, 12);
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const [user] = await User.create([{
        name: "Seed User",
        email,
        passwordHash,
        currency: "BDT",
        openingBalance: 0,
        tokenVersion: 0,
      }], { session });
      await Category.insertMany([
        { userId: user._id, name: "Salary", type: "income", color: "#198754" },
        { userId: user._id, name: "Food", type: "expense", color: "#dc3545" },
        { userId: user._id, name: "Transport", type: "expense", color: "#fd7e14" },
      ], { session });
    });
  } finally {
    await session.endSession();
  }
  console.log("Seed user created.");
  await mongoose.disconnect();
}

seed().catch((error) => {
  console.error(error);
  process.exit(1);
});
