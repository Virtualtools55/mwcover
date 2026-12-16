import { NextResponse } from "next/server";
import connectDB from "@/lib/db";
import Order from "@/models/order";
import User from "@/models/User";
import DeliveryOtp from "@/models/DeliveryOtp";
import nodemailer from "nodemailer";
import mongoose from "mongoose";
import crypto from "crypto";

export const dynamic = "force-dynamic";

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

const sanitizeString = (value) => {
  if (typeof value !== "string") return "";
  return value.trim();
};

const validOrderId = (id) => mongoose.Types.ObjectId.isValid(id);

const getCustomerEmail = async (order) => {
  let email = order.email || order.shippingAddress?.email || "";

  if (order.userId) {
    try {
      let user = null;

      if (mongoose.Types.ObjectId.isValid(order.userId)) {
        user = await User.findById(order.userId).lean();
      } else {
        user =
          (await User.findOne({ _id: order.userId }).lean()) ||
          (order.email ? await User.findOne({ email: order.email }).lean() : null);
      }

      if (user?.email) {
        email = user.email;
      }
    } catch (error) {
      console.error("[CUSTOMER LOOKUP ERROR]", error.message);
    }
  }

  return sanitizeString(email).toLowerCase();
};

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (char) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[char];
  });

// ---------------- GET ORDERS ----------------

export async function GET() {
  try {
    await connectDB();

    const orders = await Order.find({
      status: {
        $in: [
          "Paid",
          "Delivered",
          "Cancelled",
          "Refund Initiated",
          "Refunded",
          "Refund Failed",
        ],
      },
    })
      .sort({ createdAt: -1 })
      .lean();

    for (const order of orders) {
      if (!order.userId) continue;

      try {
        let user = null;

        if (mongoose.Types.ObjectId.isValid(order.userId)) {
          user = await User.findById(order.userId).lean();
        } else {
          user =
            (await User.findOne({ _id: order.userId }).lean()) ||
            (order.email ? await User.findOne({ email: order.email }).lean() : null);
        }

        if (user) {
          order.userId = {
            _id: user._id,
            name: user.name,
            email: user.email,
            phone: user.phone || order.phone,
            address: user.address || order.address,
            pincode: user.pincode || order.pincode,
          };
        }
      } catch (error) {
        console.error("[ORDER USER LOOKUP ERROR]", order._id, error.message);
      }
    }

    return NextResponse.json({
      success: true,
      orders,
    });
  } catch (error) {
    console.error("[GET ORDERS ERROR]", error);

    return NextResponse.json(
      {
        success: false,
        error: "Failed to load orders.",
      },
      { status: 500 }
    );
  }
}

// ---------------- POST ACTIONS (SEND OTP & VERIFY DELIVERY OTP) ----------------

export async function POST(req) {
  try {
    await connectDB();

    let body;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid request payload.",
        },
        { status: 400 }
      );
    }

    const action = sanitizeString(body?.action);
    const orderId = sanitizeString(body?.orderId);
    const newStatus = sanitizeString(body?.newStatus);

    if (!validOrderId(orderId)) {
      return NextResponse.json(
        {
          success: false,
          error: "Valid orderId is required.",
        },
        { status: 400 }
      );
    }

    if (!["send-otp", "verify-otp"].includes(action)) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid action.",
        },
        { status: 400 }
      );
    }

    if (!["Delivered", "Cancelled"].includes(newStatus)) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid target status.",
        },
        { status: 400 }
      );
    }

    const order = await Order.findById(orderId);
    if (!order) {
      return NextResponse.json(
        {
          success: false,
          error: "Order not found.",
        },
        { status: 404 }
      );
    }

    const now = new Date();

    if (
      ["Delivered", "Cancelled", "Refund Initiated", "Refunded"].includes(
        order.status
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          error: `Order is already '${order.status}'.`,
        },
        { status: 400 }
      );
    }

    const cleanEmail = await getCustomerEmail(order);
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json(
        {
          success: false,
          error: "Valid customer email not found.",
        },
        { status: 400 }
      );
    }

    // ---------------- SEND OTP ----------------

    if (action === "send-otp") {
      const existingOtp = await DeliveryOtp.findOne({ orderId });

      if (existingOtp?.lockedUntil && new Date(existingOtp.lockedUntil) > now) {
        const minutes = Math.ceil(
          (new Date(existingOtp.lockedUntil) - now) / 60000
        );

        return NextResponse.json(
          {
            success: false,
            error: `OTP locked. Try again after ${minutes} minute(s).`,
          },
          { status: 429 }
        );
      }

      const generatedOtp = crypto.randomInt(100000, 1000000).toString();
      const expiryTime = new Date(now.getTime() + 10 * 60 * 1000);

      await DeliveryOtp.findOneAndUpdate(
        { orderId },
        {
          $set: {
            otp: generatedOtp,
            otpExpires: expiryTime,
            failedAttempts: 0,
            lockedUntil: null,
          },
        },
        {
          upsert: true,
          returnDocument: "after",
          setDefaultsOnInsert: true,
        }
      );

      const actionTitle =
        newStatus === "Cancelled"
          ? "Order Cancellation"
          : "Order Delivery Confirmation";

      try {
        await transporter.sendMail({
          from: `"Caseo" <${process.env.EMAIL_USER}>`,
          to: cleanEmail,
          subject: `Verification Code for ${actionTitle} - Caseo`,
          html: `
            <div style="
              font-family: Arial, sans-serif;
              padding: 25px;
              background: #0b0b0b;
              color: #ffffff;
              border-radius: 16px;
              max-width: 450px;
              margin: auto;
            ">
              <h2 style="color: #fbbf24;">
                Caseo Secure Dispatch
              </h2>

              <p style="color: #cccccc;">
                Your delivery agent has requested
                ${escapeHtml(actionTitle)}
                for Order #${escapeHtml(order._id.toString())}.
              </p>

              <p style="color: #cccccc;">
                Your verification OTP:
              </p>

              <div style="
                text-align: center;
                margin: 20px 0;
              ">
                <span style="
                  font-size: 36px;
                  letter-spacing: 8px;
                  color: #fbbf24;
                  background: #1a1a1a;
                  padding: 12px 24px;
                  border-radius: 12px;
                  font-weight: bold;
                  display: inline-block;
                ">
                  ${generatedOtp}
                </span>
              </div>

              <p style="
                font-size: 12px;
                color: #999999;
                text-align: center;
              ">
                This OTP expires in 10 minutes.
                Do not share it with anyone else.
              </p>
            </div>
          `,
        });
      } catch (mailError) {
        await DeliveryOtp.deleteOne({ orderId });
        console.error("[OTP EMAIL ERROR]", mailError);

        return NextResponse.json(
          {
            success: false,
            error: "Failed to send OTP email. Please try again.",
          },
          { status: 500 }
        );
      }

      return NextResponse.json({
        success: true,
        message: `OTP sent successfully to ${cleanEmail}`,
      });
    }

    // ---------------- VERIFY DELIVERY OTP ----------------

    if (action === "verify-otp") {
      if (newStatus !== "Delivered") {
        return NextResponse.json(
          {
            success: false,
            error: "Use /api/delivery/orders/cancel and /api/delivery/orders/refund for cancellations.",
          },
          { status: 400 }
        );
      }

      const providedOtp = sanitizeString(body?.otp);

      if (!/^\d{6}$/.test(providedOtp)) {
        return NextResponse.json(
          {
            success: false,
            error: "Enter a valid 6-digit OTP.",
          },
          { status: 400 }
        );
      }

      const otpRecord = await DeliveryOtp.findOne({ orderId });
      if (!otpRecord) {
        return NextResponse.json(
          {
            success: false,
            error: "OTP not found. Please request a new OTP.",
          },
          { status: 400 }
        );
      }

      if (otpRecord.lockedUntil && new Date(otpRecord.lockedUntil) > now) {
        const minutes = Math.ceil(
          (new Date(otpRecord.lockedUntil) - now) / 60000
        );

        return NextResponse.json(
          {
            success: false,
            error: `OTP locked. Try again after ${minutes} minute(s).`,
          },
          { status: 429 }
        );
      }

      if (!otpRecord.otpExpires || now > new Date(otpRecord.otpExpires)) {
        await DeliveryOtp.deleteOne({ orderId });

        return NextResponse.json(
          {
            success: false,
            error: "OTP expired. Please request a new OTP.",
          },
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
            error: `Wrong OTP. ${3 - attempts} attempt(s) remaining.`,
          },
          { status: 400 }
        );
      }

      order.status = "Delivered";
      order.deliveredAt = now;

      await order.save();
      await DeliveryOtp.deleteOne({ orderId });

      return NextResponse.json({
        success: true,
        stage: "delivered",
        message: "OTP verified. Order successfully marked as delivered!",
        order,
      });
    }

    return NextResponse.json(
      {
        success: false,
        error: "Invalid action.",
      },
      { status: 400 }
    );
  } catch (error) {
    console.error("[DELIVERY API ERROR]", error);

    return NextResponse.json(
      {
        success: false,
        error: "Failed to process delivery action.",
      },
      { status: 500 }
    );
  }
}