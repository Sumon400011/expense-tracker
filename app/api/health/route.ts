import "server-only";
import { NextResponse } from "next/server";
import { connectDb } from "@/lib/db";
import mongoose from "mongoose";

export async function GET() {
  const required = [
    "MONGODB_URI",
    "JWT_SECRET",
  ];
  const missing = required.filter((key) => !process.env[key]?.trim());
  if (missing.length > 0) {
    return NextResponse.json({
      status: "error",
      missing,
    }, { status: 503 });
  }

  try {
    await connectDb();
    await mongoose.connection.db?.admin().ping();
    return NextResponse.json({ status: "ok" });
  } catch (error) {
    console.error("Health check database error", error);
    return NextResponse.json({
      status: "error",
      database: "unavailable",
    }, { status: 503 });
  }
}
