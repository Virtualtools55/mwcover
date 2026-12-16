This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://github.com/vercel/next.js/tree/canary/packages/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.js`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

DELIVERY ROUTE FUNCTINALITY STRUCTURE & FUNCTIONALITY 

# Caseo Delivery Dispatch & Refund Module

This module manages delivery dispatch orders, customer OTP verification over email, OTP-confirmed order delivery and cancellation, and Razorpay refund initiation for **Caseo**.

## Architecture Overview

The backend is split into focused Next.js App Router route handlers so order listing, OTP delivery confirmation, cancellation, and Razorpay refunds can be maintained and debugged independently.

| Route | Responsibility |
| --- | --- |
| `app/api/delivery/orders/route.js` | Lists dispatch orders (`GET`), sends 6-digit OTP emails (`POST` with `action: "send-otp"`), and verifies OTP to mark orders `Delivered` (`POST` with `action: "verify-otp"` and `newStatus: "Delivered"`). |
| `app/api/delivery/orders/cancel/route.js` | Validates OTP (when `requireOtp` is not `false`), guards against duplicate updates, sets `status: "Cancelled"` and `cancelledAt`, and clears the used `DeliveryOtp` record. |
| `app/api/delivery/orders/refund/route.js` | Fetches the Razorpay payment (`pay_...`), checks `status === "captured"` and integer paise amount, calls `razorpay.payments.refund`, and updates `status` to `Refund Initiated` (saving `razorpayRefundId`) or `Refund Failed` (saving `refundNote`). |
| `app/delivery/page.js` | Delivery agent UI for status filtering, order details, image zoom lightbox, OTP modal with 60-second resend timer, and `Cancel Order` / `Mark Delivered` actions. |

## Environment Variables

Configure these values in `.env.local` for local development and in your deployment environment (such as Vercel):

```env
MONGODB_URI=your_mongodb_connection_string
RAZORPAY_KEY_ID=rzp_live_or_rzp_test_key_id
RAZORPAY_KEY_SECRET=your_razorpay_key_secret
EMAIL_USER=your_gmail_address
EMAIL_PASS=your_gmail_app_password


Order & OTP Lifecycle
Order Statuses
Paid: Eligible for delivery or cancellation.

Delivered: OTP verified for delivery; deliveredAt timestamp recorded.

Cancelled: OTP verified for cancellation; cancelledAt timestamp recorded.

Refund Initiated: Razorpay refund created and razorpayRefundId stored.

Refund Failed: Cancellation recorded, but Razorpay refund did not complete; refundNote stores the failure stage and reason.

Refunded: Terminal refunded state shown in dispatch filters.

OTP Security Rules
Generation: 6-digit code generated via crypto.randomInt(100000, 1000000) and stored in DeliveryOtp with a 10-minute expiry (otpExpires).

Attempt Limit & Lockout: Up to 3 wrong OTP attempts are allowed; on the 3rd failure, failedAttempts resets and lockedUntil is set 30 minutes ahead (429 response while locked).

Single Use & Cleanup: Expired OTPs or OTPs used in a verified action are removed from DeliveryOtp.

API Usage & Payloads
Fetch Dispatch Orders
GET /api/delivery/orders

Returns { success: true, orders } sorted by createdAt descending, attaching customer contact fields (name, email, phone, address, pincode) from User when available.

Send OTP
POST /api/delivery/orders

JSON
{
  "action": "send-otp",
  "orderId": "6b1d8896e3a5f0272893540a",
  "newStatus": "Cancelled"
}
Confirm Delivery with OTP
POST /api/delivery/orders

JSON
{
  "action": "verify-otp",
  "orderId": "6b1d8896e3a5f0272893540a",
  "newStatus": "Delivered",
  "otp": "482910"
}
Cancel Order with OTP
POST /api/delivery/orders/cancel

JSON
{
  "orderId": "6b1d8896e3a5f0272893540a",
  "otp": "482910",
  "requireOtp": true
}
Initiate Razorpay Refund
POST /api/delivery/orders/refund

JSON
{
  "orderId": "6b1d8896e3a5f0272893540a"
}
