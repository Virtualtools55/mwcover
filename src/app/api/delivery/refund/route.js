import { NextResponse } from "next/server";
import connectDB from "@/lib/db";
import Order from "@/models/order";
import User from "@/models/User";
import mongoose from "mongoose";
import Razorpay from "razorpay";

export const dynamic = "force-dynamic";

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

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

    if (order.status === "Delivered") {
      return NextResponse.json(
        { success: false, stage: "order_status_check", error: "Delivered orders cannot be refunded." },
        { status: 400 }
      );
    }

    if (["Refund Initiated", "Refunded"].includes(order.status)) {
      return NextResponse.json({
        success: true,
        stage: "already_refunded",
        refundInitiated: true,
        refundStatus: order.status,
        refundId: order.razorpayRefundId || null,
        message: `Refund is already '${order.status}'.`,
        order,
      });
    }

    let customerEmail = sanitizeString(order.email || order.shippingAddress?.email || "");
    if (!customerEmail && order.userId && mongoose.Types.ObjectId.isValid(order.userId)) {
      const userDoc = await User.findById(order.userId).select("email").lean();
      if (userDoc?.email) customerEmail = sanitizeString(userDoc.email);
    }

    let refundInitiated = false;
    let resolvedRefundStatus = "Refund Failed";
    let refundWarning = "";
    let refundStage = "none";
    let paymentAmountPaise = null;

    const paymentId = sanitizeString(order.razorpayPaymentId || order.paymentId || "");
    const keyId = process.env.RAZORPAY_KEY_ID || "";
    const keySecret = process.env.RAZORPAY_KEY_SECRET || "";

    if (!keyId || !keySecret) {
      refundStage = "missing_env_keys";
      refundWarning = "Razorpay environment keys are missing.";
    } else if (!paymentId.startsWith("pay_")) {
      refundStage = "invalid_payment_id";
      refundWarning = "Valid Razorpay payment ID not found on order.";
    } else {
      try {
        const paymentDetails = await razorpay.payments.fetch(paymentId);
        paymentAmountPaise = Number(paymentDetails?.amount);

        if (paymentDetails.status !== "captured") {
          refundStage = "payment_not_captured";
          refundWarning = `Payment status is '${paymentDetails.status}'. Refund requires a captured payment.`;
        } else if (!Number.isSafeInteger(paymentAmountPaise) || paymentAmountPaise <= 0) {
          refundStage = "invalid_payment_amount";
          refundWarning = "Invalid payment amount in paise from Razorpay.";
        } else {
          const refundResponse = await razorpay.payments.refund(paymentId, {
            amount: paymentAmountPaise,
            notes: {
              reason: "Order cancelled via Caseo dispatch",
              orderId: order._id.toString(),
              customerEmail: customerEmail || undefined,
            },
          });

          if (!refundResponse?.id) {
            throw new Error("Razorpay did not return a refund ID.");
          }

          order.razorpayRefundId = refundResponse.id;
          refundInitiated = true;

          const razorpayRefundState = sanitizeString(refundResponse.status).toLowerCase();
          if (razorpayRefundState === "processed") {
            resolvedRefundStatus = "Refunded";
            refundStage = "refund_processed";
          } else {
            resolvedRefundStatus = "Refund Initiated";
            refundStage = "refund_initiated";
          }
        }
      } catch (refundError) {
        refundStage = "razorpay_refund_api_error";
        refundWarning =
          refundError?.error?.description ||
          refundError?.message ||
          "Razorpay refund request failed.";

        console.error("[REFUND ORDER API ERROR]", {
          orderId: order._id.toString(),
          paymentId,
          keyPrefix: keyId.slice(0, 12),
          keyMode: keyId.startsWith("rzp_live_")
            ? "live"
            : keyId.startsWith("rzp_test_")
            ? "test"
            : "unknown",
          paymentAmountPaise,
          statusCode: refundError?.statusCode,
          error: refundError?.error,
          message: refundError?.message,
        });
      }
    }

    if (!order.cancelledAt) {
      order.cancelledAt = new Date();
    }

    if (refundInitiated) {
      order.status = resolvedRefundStatus;
      order.refundNote = null;
    } else {
      order.status = "Refund Failed";
      order.refundNote = `[${refundStage}] ${refundWarning}`;
    }

    await order.save();

    return NextResponse.json({
      success: true,
      stage: refundStage,
      refundInitiated,
      refundStatus: order.status,
      refundId: order.razorpayRefundId || null,
      warning: refundWarning || null,
      message: refundInitiated
        ? resolvedRefundStatus === "Refunded"
          ? "Razorpay refund completed immediately."
          : "Razorpay refund initiated."
        : `Order cancelled, but refund failed: ${refundWarning}`,
      order,
    });
  } catch (error) {
    console.error("[REFUND ROUTE UNHANDLED ERROR]", error);
    return NextResponse.json(
      { success: false, stage: "unhandled_error", error: "Failed to process refund." },
      { status: 500 }
    );
  }
}