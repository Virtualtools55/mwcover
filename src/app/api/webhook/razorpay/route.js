import { NextResponse } from "next/server";
import crypto from "crypto";
import mongoose from "mongoose";
import connectDB from "@/lib/db";
import Order from "@/models/order";

export const dynamic = "force-dynamic";

const verifySignature = (bodyText, signature, secret) => {
  const expected = crypto
    .createHmac("sha256", secret)
    .update(bodyText)
    .digest("hex");

  const sigBuf = Buffer.from(signature, "utf8");
  const expBuf = Buffer.from(expected, "utf8");

  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
};

const findOrderForRefund = async (refundEntity) => {
  const noteOrderId = refundEntity?.notes?.orderId;

  if (noteOrderId && mongoose.Types.ObjectId.isValid(noteOrderId)) {
    const byId = await Order.findById(noteOrderId);
    if (byId) return byId;
  }

  const queries = [];
  if (refundEntity?.id) {
    queries.push({ razorpayRefundId: refundEntity.id });
  }
  if (refundEntity?.payment_id) {
    queries.push({ razorpayPaymentId: refundEntity.payment_id });
    queries.push({ paymentId: refundEntity.payment_id });
  }

  if (queries.length === 0) return null;
  return Order.findOne({ $or: queries });
};

export async function POST(req) {
  try {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!webhookSecret) {
      console.error("[WEBHOOK ERROR] RAZORPAY_WEBHOOK_SECRET is missing.");
      return NextResponse.json(
        { success: false, error: "Webhook secret not configured" },
        { status: 500 }
      );
    }

    const bodyText = await req.text();
    const signature = req.headers.get("x-razorpay-signature");

    if (!signature) {
      return NextResponse.json(
        { success: false, error: "Missing signature header" },
        { status: 400 }
      );
    }

    if (!verifySignature(bodyText, signature, webhookSecret)) {
      return NextResponse.json(
        { success: false, error: "Invalid signature" },
        { status: 400 }
      );
    }

    const event = JSON.parse(bodyText);
    const refundEntity = event?.payload?.refund?.entity;

    if (!refundEntity) {
      return NextResponse.json({ success: true, ignored: true }, { status: 200 });
    }

    await connectDB();

    const order = await findOrderForRefund(refundEntity);
    if (!order) {
      console.warn("[WEBHOOK] No matching order found for refund:", refundEntity.id);
      return NextResponse.json({ success: true, matched: false }, { status: 200 });
    }

    if (event.event === "refund.processed") {
      if (order.status !== "Refunded") {
        order.status = "Refunded";
        order.razorpayRefundId = refundEntity.id || order.razorpayRefundId;
        order.refundNote = null;
        await order.save();
        console.log(`[WEBHOOK SUCCESS] Order ${order._id} marked as Refunded.`);
      }
    } else if (event.event === "refund.failed") {
      if (order.status !== "Refunded") {
        order.status = "Refund Failed";
        order.razorpayRefundId = refundEntity.id || order.razorpayRefundId;
        order.refundNote = "[webhook_refund_failed] Razorpay reported refund.failed.";
        await order.save();
        console.log(`[WEBHOOK FAILED] Order ${order._id} refund failed.`);
      }
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (err) {
    console.error("[WEBHOOK ERROR]", err);
    return NextResponse.json(
      { success: false, error: "Webhook processing failed" },
      { status: 500 }
    );
  }
}