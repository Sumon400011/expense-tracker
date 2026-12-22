import "server-only";
import { NextResponse } from "next/server";
import { connectDb } from "@/lib/db";
import mongoose from "mongoose";

export async function GET() {
  const required = [
    "MONGODB_URI",
    "JWT_SECRET",
  ];
  const missing = required.filter((key) => {
    const value = process.env[key]?.trim();
    return !value || value.includes("replace-with");
  });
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
    const mongoError = error as { name?: string; code?: number; codeName?: string; message?: string };
    let reason = "connection_failed";
    const message = mongoError.message || "";
    if (mongoError.name === "MongoServerSelectionError") reason = "network_or_auth_unreachable";
    if (mongoError.code === 18 || mongoError.codeName === "AuthenticationFailed") reason = "authentication_failed";
    if (/ENOTFOUND|querySrv/i.test(message)) reason = "invalid_mongodb_hostname";
    if (/ETIMEDOUT|ECONNREFUSED/i.test(message)) reason = "network_or_ip_not_allowed";
    return NextResponse.json({
      status: "error",
      database: "unavailable",
      reason,
    }, { status: 503 });
  }
}
