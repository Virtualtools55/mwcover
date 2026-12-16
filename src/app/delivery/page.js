// app/delivery/page.js
"use client";

import { useState, useEffect } from "react";
import {
  ShieldAlert,
  Package,
  Loader2,
  RefreshCw,
  XCircle,
  CheckCircle,
  Lock,
  Phone,
  ZoomIn,
  X,
  ShoppingBag,
  MapPin,
  Sparkles,
  RotateCcw,
} from "lucide-react";

const sanitizeOtpInput = (value) => {
  if (typeof value !== "string") return "";
  return value.replace(/\D/g, "").slice(0, 6);
};

const getStatusLabel = (status) => {
  if (status === "Refunded") return "Refund Completed";
  if (status === "Refund Initiated") return "Refund Initiated";
  if (status === "Refund Failed") return "Refund Failed";
  return status || "Unknown";
};

const getStatusBadgeStyle = (status) => {
  switch (status) {
    case "Paid":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "Delivered":
      return "bg-sky-50 text-sky-700 border-sky-200";
    case "Refund Initiated":
      return "bg-amber-50 text-amber-700 border-amber-200";
    case "Refunded":
      return "bg-purple-50 text-purple-700 border-purple-200";
    case "Cancelled":
    case "Refund Failed":
      return "bg-rose-50 text-rose-700 border-rose-200";
    default:
      return "bg-stone-100 text-stone-700 border-stone-200";
  }
};

export default function DeliveryPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [targetStatus, setTargetStatus] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [refundingOrderId, setRefundingOrderId] = useState(null);

  const [resendTimer, setResendTimer] = useState(60);
  const [canResend, setCanResend] = useState(false);

  const [zoomImageUrl, setZoomImageUrl] = useState(null);
  const [zoomImageTitle, setZoomImageTitle] = useState("");
  const [zoomImagePrice, setZoomImagePrice] = useState("");

  const [toast, setToast] = useState({ show: false, message: "", type: "success" });

  const showToast = (message, type = "success") => {
    setToast({ show: true, message, type });
    setTimeout(() => {
      setToast({ show: false, message: "", type: "success" });
    }, 4500);
  };

  useEffect(() => {
    if (!modalOpen || !otpSent) return;
    if (resendTimer <= 0) {
      setCanResend(true);
      return;
    }
    const interval = setInterval(() => {
      setResendTimer((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [modalOpen, otpSent, resendTimer]);

  const fetchDeliveryOrders = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/delivery/orders", { cache: "no-store" });
      const json = await res.json();
      if (json.success) {
        setOrders(json.orders || []);
      } else {
        showToast(json.error || "Failed to load delivery orders.", "error");
      }
    } catch {
      showToast("Network error while loading orders.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDeliveryOrders();
  }, []);

  const handleOpenModal = async (order, status) => {
    setSelectedOrder(order);
    setTargetStatus(status);
    setOtp("");
    setOtpSent(false);
    setResendTimer(60);
    setCanResend(false);
    setModalOpen(true);
    setActionLoading(true);

    try {
      const res = await fetch("/api/delivery/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send-otp",
          orderId: order._id,
          newStatus: status,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setOtpSent(true);
        setResendTimer(60);
        setCanResend(false);
        showToast("Verification OTP sent to customer's email.", "success");
      } else {
        showToast(data.error || "Failed to send OTP.", "error");
      }
    } catch {
      showToast("Network error while sending OTP.", "error");
    } finally {
      setActionLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (!canResend || actionLoading || !selectedOrder) return;
    setActionLoading(true);

    try {
      const res = await fetch("/api/delivery/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send-otp",
          orderId: selectedOrder._id,
          newStatus: targetStatus,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setOtp("");
        setOtpSent(true);
        setResendTimer(60);
        setCanResend(false);
        showToast("New verification OTP sent to customer's email.", "success");
      } else {
        showToast(data.error || "Unable to resend OTP right now.", "error");
      }
    } catch {
      showToast("Network error while resending OTP.", "error");
    } finally {
      setActionLoading(false);
    }
  };

  const triggerRefundApi = async (orderId) => {
    const res = await fetch("/api/delivery/refund", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId }),
    });
    return res.json();
  };

  const handleVerifyOtp = async () => {
    const cleanOtp = sanitizeOtpInput(otp);
    if (cleanOtp.length !== 6) {
      showToast("Please enter a valid 6-digit OTP.", "error");
      return;
    }
    if (!selectedOrder?._id) return;

    setActionLoading(true);

    try {
      if (targetStatus === "Delivered") {
        const res = await fetch("/api/delivery/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "verify-otp",
            orderId: selectedOrder._id,
            otp: cleanOtp,
            newStatus: "Delivered",
          }),
        });
        const data = await res.json();

        if (data.success) {
          showToast(data.message || "Order marked as delivered!", "success");
          setModalOpen(false);
          await fetchDeliveryOrders();
        } else {
          showToast(data.error || "Delivery verification failed.", "error");
        }
        return;
      }

      // Step 1: Verify OTP and cancel order via /api/delivery/cancel
      const cancelRes = await fetch("/api/delivery/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: selectedOrder._id,
          otp: cleanOtp,
          requireOtp: true,
        }),
      });
      const cancelData = await cancelRes.json();

      if (!cancelData.success) {
        showToast(cancelData.error || "Order cancellation failed.", "error");
        return;
      }

      // Step 2: Initiate Razorpay refund via /api/delivery/refund
      const refundData = await triggerRefundApi(selectedOrder._id);

      if (refundData.refundInitiated) {
        showToast(
          refundData.message || "Order cancelled and Razorpay refund initiated.",
          "success"
        );
      } else {
        showToast(
          `Order cancelled. ${refundData.warning || refundData.error || "Refund failed."}`,
          "error"
        );
      }

      setModalOpen(false);
      await fetchDeliveryOrders();
    } catch {
      showToast("Network error while verifying OTP.", "error");
    } finally {
      setActionLoading(false);
    }
  };

  const handleRetryRefund = async (orderId) => {
    if (!orderId || refundingOrderId) return;
    setRefundingOrderId(orderId);

    try {
      const refundData = await triggerRefundApi(orderId);
      if (refundData.refundInitiated) {
        showToast(refundData.message || "Razorpay refund initiated.", "success");
      } else {
        showToast(
          refundData.warning || refundData.error || "Refund attempt did not succeed.",
          "error"
        );
      }
      await fetchDeliveryOrders();
    } catch {
      showToast("Network error while initiating refund.", "error");
    } finally {
      setRefundingOrderId(null);
    }
  };

  const filteredOrders = orders.filter((order) => {
    if (statusFilter === "ALL") return true;
    if (statusFilter === "REFUND") {
      return ["Refund Initiated", "Refunded", "Cancelled", "Refund Failed"].includes(order.status);
    }
    return order.status === statusFilter;
  });

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center text-stone-900">
        <Loader2 className="w-8 h-8 animate-spin text-amber-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-stone-900 p-4 sm:p-6 md:p-10 relative">
      {/* Floating Toast Notification */}
      <div
        className={`fixed top-6 right-6 z-50 transition-all duration-300 transform ${
          toast.show
            ? "opacity-100 translate-y-0 pointer-events-auto"
            : "opacity-0 -translate-y-4 pointer-events-none"
        }`}
      >
        <div
          className={`flex items-center gap-3 px-5 py-3.5 rounded-2xl shadow-xl border text-xs font-bold max-w-sm w-[90vw] ${
            toast.type === "error"
              ? "bg-rose-50 border-rose-200 text-rose-800"
              : "bg-neutral-900 border-amber-400/50 text-white"
          }`}
        >
          {toast.type === "error" ? (
            <ShieldAlert className="w-4 h-4 text-rose-500 shrink-0" />
          ) : (
            <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
          )}
          <span className="leading-relaxed">{toast.message}</span>
        </div>
      </div>

      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header Section */}
        <div className="flex items-center justify-between border-b border-stone-200 pb-5 bg-white/60 backdrop-blur-md p-5 rounded-2xl shadow-xs">
          <div>
            <h1 className="text-xl sm:text-2xl font-serif font-bold text-stone-900 tracking-tight">
              Caseo Delivery Dispatch
            </h1>
            <p className="text-[11px] text-stone-500 font-medium mt-1">
              Track Paid, Delivered, Refund Initiated &amp; Refund Completed Orders
            </p>
          </div>
          <button
            onClick={fetchDeliveryOrders}
            className="px-4 py-2.5 bg-stone-900 hover:bg-stone-800 text-stone-50 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition-all shadow-sm active:scale-95"
          >
            <RefreshCw className="w-3.5 h-3.5 text-amber-400" />
            <span>Refresh</span>
          </button>
        </div>

        {/* Status Filter Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { key: "ALL", label: `All (${orders.length})` },
            { key: "Paid", label: "Paid" },
            { key: "Delivered", label: "Delivered" },
            { key: "REFUND", label: "Refund / Cancelled" },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                statusFilter === tab.key
                  ? "bg-stone-900 text-white border-stone-900 shadow-xs"
                  : "bg-white text-stone-600 border-stone-200 hover:bg-stone-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Orders List */}
        <div className="space-y-5">
          {filteredOrders.length === 0 ? (
            <div className="bg-white rounded-2xl p-12 text-center border border-stone-200/80 shadow-sm space-y-3">
              <ShoppingBag className="w-8 h-8 text-stone-300 mx-auto" />
              <p className="text-xs text-stone-500 font-medium">
                No orders found for the selected status.
              </p>
            </div>
          ) : (
            filteredOrders.map((order) => {
              const customerName =
                order.userId?.name ||
                order.name ||
                order.shippingAddress?.name ||
                order.customerName ||
                "Customer";

              const customerEmail =
                order.userId?.email ||
                order.email ||
                order.shippingAddress?.email ||
                order.customerEmail ||
                "No Email";

              const customerPhone =
                order.phone ||
                order.shippingAddress?.phone ||
                order.userId?.phone ||
                order.customerPhone ||
                order.phoneNumber ||
                "N/A";

              const deliveryAddress =
                order.address ||
                order.shippingAddress?.address ||
                order.userId?.address ||
                "Address Not Available";

              const deliveryPincode =
                order.pincode ||
                order.shippingAddress?.pincode ||
                order.userId?.pincode ||
                "";

              const canRetryRefund = ["Cancelled", "Refund Failed"].includes(order.status);

              return (
                <div
                  key={order._id}
                  className="bg-white rounded-3xl p-5 sm:p-6 border border-stone-200/90 shadow-md space-y-5 transition-all hover:shadow-lg"
                >
                  {/* Order Meta Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-stone-100 pb-3.5 gap-2">
                    <div>
                      <span className="text-[11px] font-mono text-stone-400 uppercase tracking-wider block">
                        Order ID
                      </span>
                      <span className="text-xs font-bold font-mono text-stone-900">
                        #{order._id.toUpperCase()}
                      </span>
                    </div>
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-3 py-1 rounded-full w-fit border flex items-center gap-1.5 ${getStatusBadgeStyle(
                        order.status
                      )}`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-current"></span>
                      {getStatusLabel(order.status)}
                    </span>
                  </div>

                  {/* Refund Diagnostic / ID Banner */}
                  {(order.razorpayRefundId || order.refundNote) && (
                    <div
                      className={`rounded-2xl px-4 py-3 text-[11px] border ${
                        order.refundNote
                          ? "bg-rose-50/80 border-rose-200 text-rose-800"
                          : "bg-amber-50/80 border-amber-200 text-amber-900"
                      }`}
                    >
                      {order.razorpayRefundId && (
                        <p className="font-mono font-bold">
                          Refund ID: {order.razorpayRefundId}
                        </p>
                      )}
                      {order.refundNote && (
                        <p className="font-medium mt-0.5">{order.refundNote}</p>
                      )}
                    </div>
                  )}

                  {/* Customer Contact Card */}
                  <div className="bg-gradient-to-r from-amber-50/60 to-orange-50/30 border border-amber-200/60 rounded-2xl p-4 space-y-3 text-xs">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                      <div>
                        <p className="font-bold text-stone-900 text-sm">{customerName}</p>
                        <p className="text-stone-500 text-[11px] mt-0.5">{customerEmail}</p>
                      </div>
                      {customerPhone !== "N/A" ? (
                        <a
                          href={`tel:${customerPhone}`}
                          className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold flex items-center gap-2 transition-all shadow-xs active:scale-95"
                        >
                          <Phone className="w-3.5 h-3.5" /> Call: {customerPhone}
                        </a>
                      ) : (
                        <span className="text-rose-600 text-xs font-semibold bg-rose-50 px-3 py-1.5 rounded-xl border border-rose-200">
                          No Phone Number Provided
                        </span>
                      )}
                    </div>

                    {/* Delivery Address Section */}
                    <div className="pt-2 border-t border-amber-200/50 flex items-start gap-2 text-stone-800">
                      <MapPin className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold text-[11px] text-stone-900 uppercase block">
                          Delivery Address:
                        </span>
                        <p className="text-xs font-medium text-stone-700 leading-snug mt-0.5">
                          {deliveryAddress} {deliveryPincode ? `- ${deliveryPincode}` : ""}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Products Ordered Section */}
                  <div className="space-y-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                      Ordered Mobile Cover(s)
                    </p>
                    {order.products?.map((p, idx) => {
                      const productImg = p.image || p.img || p.imgUrl || p.imageUrl;
                      return (
                        <div
                          key={idx}
                          className="flex items-center gap-4 bg-stone-50/80 p-4 rounded-2xl border border-stone-200/70"
                        >
                          {productImg ? (
                            <div
                              onClick={() => {
                                setZoomImageUrl(productImg);
                                setZoomImageTitle(p.title || "Mobile Cover");
                                setZoomImagePrice(p.price);
                              }}
                              className="relative group cursor-pointer w-20 h-20 rounded-xl overflow-hidden border border-stone-300 bg-white shadow-xs shrink-0"
                              title="Click to zoom image"
                            >
                              <img
                                src={productImg}
                                alt={p.title || "Product"}
                                className="object-cover w-full h-full group-hover:scale-110 transition-transform duration-300"
                              />
                              <div className="absolute inset-0 bg-stone-950/40 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center transition-opacity text-white">
                                <ZoomIn className="w-5 h-5 mb-0.5" />
                                <span className="text-[9px] font-bold uppercase tracking-wider">Zoom</span>
                              </div>
                            </div>
                          ) : (
                            <div className="w-20 h-20 bg-stone-200/80 rounded-xl flex items-center justify-center shrink-0">
                              <Package className="w-6 h-6 text-stone-400" />
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <h4 className="text-xs sm:text-sm font-bold text-stone-900 truncate">
                              {p.title || p.name || "Caseo Cover"}
                            </h4>
                            <p className="text-[11px] text-stone-500 font-medium mt-1">
                              Quantity:{" "}
                              <span className="text-stone-900 font-bold">{p.quantity || 1}</span>
                            </p>
                          </div>
                          <div className="text-right">
                            <span className="text-[10px] text-stone-400 block uppercase">Price</span>
                            <span className="text-xs sm:text-sm font-black text-stone-900">
                              ₹{p.price * (p.quantity || 1)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Footer Action Buttons */}
                  <div className="pt-4 border-t border-stone-100 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs">
                    <div>
                      <span className="text-stone-500 text-[11px]">Total Bill Amount:</span>
                      <strong className="text-stone-900 font-black text-base ml-1.5">
                        ₹{order.amount}
                      </strong>
                      <span className="text-stone-400 text-[10px] block mt-0.5 font-mono">
                        Placed on: {new Date(order.createdAt).toLocaleString()}
                      </span>
                    </div>

                    {order.status === "Paid" ? (
                      <div className="flex items-center gap-2.5 w-full sm:w-auto">
                        <button
                          onClick={() => handleOpenModal(order, "Cancelled")}
                          className="flex-1 sm:flex-none px-4 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all active:scale-95"
                        >
                          <XCircle className="w-4 h-4" /> Cancel Order
                        </button>
                        <button
                          onClick={() => handleOpenModal(order, "Delivered")}
                          className="flex-1 sm:flex-none px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-sm active:scale-95"
                        >
                          <CheckCircle className="w-4 h-4" /> Mark Delivered
                        </button>
                      </div>
                    ) : canRetryRefund ? (
                      <div className="flex items-center gap-2.5 w-full sm:w-auto">
                        <button
                          type="button"
                          onClick={() => handleRetryRefund(order._id)}
                          disabled={refundingOrderId === order._id}
                          className="flex-1 sm:flex-none px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-xs active:scale-95 disabled:opacity-50"
                        >
                          {refundingOrderId === order._id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <RotateCcw className="w-4 h-4" />
                          )}
                          <span>Retry Refund</span>
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs font-bold text-stone-700 bg-stone-100 px-3.5 py-2 rounded-xl border border-stone-200">
                        {getStatusLabel(order.status)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Image Zoom Lightbox Modal */}
      {zoomImageUrl && (
        <div className="fixed inset-0 bg-stone-950/85 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="relative bg-white rounded-3xl p-5 max-w-md w-full shadow-2xl flex flex-col items-center space-y-4 border border-stone-200">
            <button
              type="button"
              onClick={() => setZoomImageUrl(null)}
              className="absolute top-4 right-4 p-2.5 bg-stone-100 hover:bg-stone-200 rounded-full text-stone-700 transition-colors cursor-pointer shadow-xs"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="text-center pr-10">
              <h3 className="text-xs sm:text-sm font-bold text-stone-900 line-clamp-1">
                {zoomImageTitle}
              </h3>
              <p className="text-xs font-black text-amber-600 mt-0.5">₹{zoomImagePrice}</p>
            </div>

            <div className="w-full aspect-square bg-stone-50 rounded-2xl overflow-hidden border border-stone-200 flex items-center justify-center p-3 shadow-inner">
              <img
                src={zoomImageUrl}
                alt="Zoomed Product Cover"
                className="object-contain w-full h-full max-h-[65vh] hover:scale-125 transition-transform duration-300 cursor-zoom-in"
              />
            </div>
            <p className="text-[10px] text-stone-400 font-medium text-center">
              Hover or pinch to inspect details closely. Tap X to close.
            </p>
          </div>
        </div>
      )}

      {/* OTP Verification Modal */}
      {modalOpen && (
        <div className="fixed inset-0 bg-stone-950/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-stone-200 rounded-3xl p-6 max-w-sm w-full space-y-5 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-amber-50 rounded-2xl border border-amber-200 shrink-0">
                <Lock className="w-5 h-5 text-amber-700" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-stone-900">Customer OTP Verification</h3>
                <p className="text-[10px] text-stone-500">
                  Sent to customer&apos;s email to confirm {targetStatus.toLowerCase()}
                </p>
              </div>
            </div>

            {actionLoading && !otpSent ? (
              <div className="py-8 flex justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-amber-600" />
              </div>
            ) : (
              <div className="space-y-4">
                <input
                  type="text"
                  maxLength={6}
                  inputMode="numeric"
                  placeholder="Enter 6-digit OTP"
                  value={otp}
                  onChange={(e) => setOtp(sanitizeOtpInput(e.target.value))}
                  className="w-full bg-stone-50 border border-stone-300 rounded-2xl px-4 py-3 text-sm text-stone-900 text-center font-mono tracking-widest focus:outline-none focus:border-amber-600 shadow-inner"
                />

                <div className="flex items-center justify-between text-[11px] px-1">
                  <span className="text-stone-500">Didn&apos;t receive OTP?</span>
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={!canResend || actionLoading}
                    className={`font-bold flex items-center gap-1 transition-colors ${
                      canResend
                        ? "text-amber-700 hover:underline cursor-pointer"
                        : "text-stone-400 cursor-not-allowed"
                    }`}
                  >
                    <RefreshCw className={`w-3 h-3 ${actionLoading ? "animate-spin" : ""}`} />
                    <span>{canResend ? "Resend OTP" : `Resend in ${resendTimer}s`}</span>
                  </button>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="flex-1 py-3 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-2xl text-xs font-bold cursor-pointer transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleVerifyOtp}
                    disabled={actionLoading}
                    className="flex-1 py-3 bg-stone-900 hover:bg-stone-800 text-stone-50 rounded-2xl text-xs font-bold cursor-pointer flex items-center justify-center gap-2 transition-colors shadow-md disabled:opacity-50"
                  >
                    {actionLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Verify &amp; Confirm
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}