import mongoose from "mongoose";

const OrderSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    phone: { type: String, default: "N/A" },
    address: { type: String, default: "N/A" },
    pincode: { type: String, default: "N/A" },
    deliveryLocation: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
      distanceKm: { type: Number, default: null },
    },
    products: [
      {
        productId: { type: String, required: true },
        title: { type: String, required: true },
        price: { type: Number, required: true },
        imageUrl: { type: String },
        quantity: { type: Number, default: 1, min: 1 },
      },
    ],
    amount: { type: Number, required: true },
    razorpayOrderId: { type: String, required: true, index: true },
    razorpayPaymentId: { type: String, default: null },
    status: {
      type: String,
      enum: [
        "Pending",
        "Processing",
        "Paid",
        "Shipped",
        "Out for Delivery",
        "Delivered",
        "Cancelled",
      ],
      default: "Paid",
    },
    cancelledAt: { type: Date, default: null },
    cancelledBy: { type: String, default: null },
    cancelReason: { type: String, default: null },
    stockRestored: { type: Boolean, default: false },
  },
  { timestamps: true }
);

OrderSchema.index({ userId: 1, createdAt: -1 });

export default mongoose.models.Order || mongoose.model("Order", OrderSchema);