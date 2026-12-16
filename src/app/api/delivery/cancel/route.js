import { NextResponse } from "next/server";
import connectDB from "@/lib/db";
import Order from "@/models/order";
import DeliveryOtp from "@/models/DeliveryOtp";
import mongoose from "mongoose";

export const dynamic = "force-dynamic";

const sanitizeString = (value) => {
  if (typeof value !== "string") return "";
  return value.trim();
};

const validOrderId = (id) => mongoose.Types.ObjectId.isValid(id);

export async function POST(req) {
  try {
    await connectDB();

    let body;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { success: false, stage: "body_parse", error: "Invalid request payload." },
        { status: 400 }
      );
    }

    const orderId = sanitizeString(body?.orderId);
    const providedOtp = sanitizeString(body?.otp);
    const requireOtp = body?.requireOtp !== false;

    if (!validOrderId(orderId)) {
      return NextResponse.json(
        { success: false, stage: "order_id_validation", error: "Valid orderId is required." },
        { status: 400 }
      );
    }

    const order = await Order.findById(orderId);
    if (!order) {
      return NextResponse.json(
        { success: false, stage: "order_lookup", error: "Order not found." },
        { status: 404 }
      );
    }

    if (["Delivered", "Cancelled", "Refund Initiated", "Refunded"].includes(order.status)) {
      return NextResponse.json(
        {
          success: false,
          stage: "order_status_check",
          error: `Order is already '${order.status}' and cannot be cancelled.`,
        },
        { status: 400 }
      );
    }

    const now = new Date();

    if (requireOtp) {
      if (!/^\d{6}$/.test(providedOtp)) {
        return NextResponse.json(
          { success: false, stage: "otp_format", error: "Enter a valid 6-digit OTP." },
          { status: 400 }
        );
      }

      const otpRecord = await DeliveryOtp.findOne({ orderId });
      if (!otpRecord) {
        return NextResponse.json(
          { success: false, stage: "otp_lookup", error: "OTP not found. Request a new OTP." },
          { status: 400 }
        );
      }

      if (otpRecord.lockedUntil && new Date(otpRecord.lockedUntil) > now) {
        const minutes = Math.ceil((new Date(otpRecord.lockedUntil) - now) / 60000);
        return NextResponse.json(
          {
            success: false,
            stage: "otp_lockout",
            error: `OTP locked. Try again after ${minutes} minute(s).`,
          },
          { status: 429 }
        );
      }

      if (!otpRecord.otpExpires || now > new Date(otpRecord.otpExpires)) {
        await DeliveryOtp.deleteOne({ orderId });
        return NextResponse.json(
          { success: false, stage: "otp_expiry", error: "OTP expired. Request a new OTP." },
          { status: 400 }
        );
      }

      if (String(otpRecord.otp).trim() !== providedOtp) {
        const attempts = (otpRecord.failedAttempts || 0) + 1;

        if (attempts >= 3) {
          otpRecord.failedAttempts = 0;
          otpRecord.lockedUntil = new Date(now.getTime() + 30 * 60 * 1000);
          await otpRecord.save();

          return NextResponse.json(
            {
              success: false,
              stage: "otp_mismatch_locked",
              error: "Three incorrect attempts. Locked for 30 minutes.",
            },
            { status: 429 }
          );
        }

        otpRecord.failedAttempts = attempts;
        await otpRecord.save();

        return NextResponse.json(
          {
            success: false,
            stage: "otp_mismatch",
            error: `Wrong OTP. ${3 - attempts} attempt(s) remaining.`,
          },
          { status: 400 }
        );
      }
    }

    order.status = "Cancelled";
    order.cancelledAt = now;
    await order.save();

    if (requireOtp) {
      await DeliveryOtp.deleteOne({ orderId });
    }

    return NextResponse.json({
      success: true,
      stage: "order_cancelled",
      message: "OTP verified. Order marked as Cancelled.",
      order,
    });
  } catch (error) {
    console.error("[CANCEL ORDER API ERROR]", error);
    return NextResponse.json(
      { success: false, stage: "unhandled_error", error: "Failed to cancel order." },
      { status: 500 }
    );
  }
}