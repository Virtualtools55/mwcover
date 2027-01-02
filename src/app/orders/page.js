// app/orders/page.js
"use client";

import { useState, useEffect } from "react";
import {
  Package,
  Loader2,
  RefreshCw,
  ShoppingBag,
  MapPin,
  CheckCircle2,
  Clock,
  RotateCcw,
  AlertCircle,
  XCircle,
  X,
} from "lucide-react";

const CANCEL_WINDOW_MS = 30 * 60 * 1000;
const CANCEL_POLICY_MESSAGE =
  "Orders can only be cancelled within 30 minutes of placing the order.";

const getCustomerStatusMeta = (status) => {
  switch (status) {
    case "Refunded":
      return {
        label: "Refund Completed",
        badgeClass: "bg-purple-50 text-purple-700 border-purple-200",
        helperText:
          "Refund complete ho chuka hai. Amount aapke original payment method me aa gaya hai ya settle ho raha hai.",
        Icon: CheckCircle2,
      };
    case "Refund Initiated":
      return {
        label: "Refund Initiated",
        badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
        helperText:
          "Refund process me hai. Bank/payment method tak pahunchne me kuch samay lag sakta hai.",
        Icon: RotateCcw,
      };
    case "Refund Failed":
      return {
        label: "Refund Failed",
        badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
        helperText:
          "Refund initiate karne me dikkat aayi hai. Kripya Caseo support se sampark karein.",
        Icon: AlertCircle,
      };
    case "Delivered":
      return {
        label: "Delivered",
        badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
        helperText: "Aapka order deliver ho chuka hai.",
        Icon: CheckCircle2,
      };
    case "Paid":
      return {
        label: "Paid",
        badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
        helperText:
          "Payment confirmed. Your order is ready for delivery.",
        Icon: Clock,
      };
    case "Cancelled":
      return {
        label: "Cancelled",
        badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
        helperText: "Ye order cancel kar diya gaya hai.",
        Icon: AlertCircle,
      };
    default:
      return {
        label: status || "Processing",
        badgeClass: "bg-stone-100 text-stone-700 border-stone-200",
        helperText: "Order update jaari hai.",
        Icon: Package,
      };
  }
};

export default function OrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [cancellingId, setCancellingId] = useState(null);
  const [cancelPopup, setCancelPopup] = useState({
    open: false,
    message: CANCEL_POLICY_MESSAGE,
    orderId: null,
    canConfirm: false,
  });

  const fetchOrders = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/orders/list", { cache: "no-store" });
      const data = await res.json();
      if (data.success) {
        setOrders(data.orders || []);
      } else {
        setError(data.error || "Orders load nahi ho sake.");
      }
    } catch {
      setError("Network error aaya. Dobara koshish karein.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  // Keep current time updated so the 30-minute cancel eligibility stays accurate
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const openCancelModal = (order, remainingMs, isTerminalStatus) => {
    if (isTerminalStatus) return;

    const withinWindow = remainingMs > 0;
    setCancelPopup({
      open: true,
      message: CANCEL_POLICY_MESSAGE,
      orderId: order._id,
      canConfirm: withinWindow,
    });
  };

  const confirmCancelOrder = async () => {
    const targetId = cancelPopup.orderId;
    if (!targetId || !cancelPopup.canConfirm) {
      setCancelPopup((prev) => ({ ...prev, open: false }));
      return;
    }

    setCancellingId(targetId);
    setError("");
    try {
      const res = await fetch("/api/orders/cancel30minutes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: targetId }),
      });
      const data = await res.json().catch(() => null);

      if (res.status === 409 || res.status === 400) {
        setCancelPopup({
          open: true,
          message: data?.error || CANCEL_POLICY_MESSAGE,
          orderId: targetId,
          canConfirm: false,
        });
        await fetchOrders();
        return;
      }

      if (!res.ok || !data?.success) {
        setError(data?.error || "Order cancel nahi ho saka.");
        setCancelPopup((prev) => ({ ...prev, open: false }));
        return;
      }

      setOrders((prev) =>
        prev.map((o) =>
          o._id === targetId
            ? { ...o, status: data.status || "Cancelled" }
            : o
        )
      );
      setCancelPopup((prev) => ({ ...prev, open: false }));
    } catch {
      setError("Cancel karte waqt network error aaya.");
      setCancelPopup((prev) => ({ ...prev, open: false }));
    } finally {
      setCancellingId(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center text-stone-900">
        <Loader2 className="w-8 h-8 animate-spin text-amber-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-stone-900 p-4 sm:p-6 md:p-10">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-stone-200 pb-5 bg-white/70 backdrop-blur-md p-5 rounded-2xl shadow-xs">
          <div>
            <h1 className="text-xl sm:text-2xl font-serif font-bold text-stone-900 tracking-tight">
              My Orders
            </h1>
            <p className="text-[11px] text-stone-500 font-medium mt-1">
              Apne Caseo orders aur refund status yahan check karein
            </p>
          </div>
          <button
            type="button"
            onClick={fetchOrders}
            className="px-4 py-2.5 bg-stone-900 hover:bg-stone-800 text-stone-50 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition-all shadow-sm active:scale-95"
          >
            <RefreshCw className="w-3.5 h-3.5 text-amber-400" />
            <span>Refresh</span>
          </button>
        </div>

        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl p-4 text-xs font-bold">
            {error}
          </div>
        )}

        {/* Orders List */}
        {orders.length === 0 ? (
          <div className="bg-white rounded-3xl p-12 text-center border border-stone-200/80 shadow-sm space-y-3">
            <ShoppingBag className="w-8 h-8 text-stone-300 mx-auto" />
            <p className="text-xs text-stone-500 font-medium">
              Abhi koi order nahi mila.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {orders.map((order) => {
              const meta = getCustomerStatusMeta(order.status);
              const StatusIcon = meta.Icon;

              const deliveryAddress =
                order.address ||
                order.shippingAddress?.address ||
                "Address Not Available";
              const deliveryPincode =
                order.pincode || order.shippingAddress?.pincode || "";

              const createdMs = new Date(order.createdAt).getTime();
              const deadlineMs = createdMs + CANCEL_WINDOW_MS;
              const remainingMs = Math.max(0, deadlineMs - nowMs);
              const isWithin30Min = Number.isFinite(createdMs) && remainingMs > 0;

              const isTerminalStatus = [
                "Cancelled",
                "Delivered",
                "Refunded",
                "Refund Initiated",
              ].includes(order.status);

              const isCancelDisabled = isTerminalStatus || !isWithin30Min;

              return (
                <div
                  key={order._id}
                  className="bg-white rounded-3xl p-5 sm:p-6 border border-stone-200/90 shadow-md space-y-4"
                >
                  {/* Order Top Meta */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-stone-100 pb-3.5 gap-2">
                    <div>
                      <span className="text-[11px] font-mono text-stone-400 uppercase tracking-wider block">
                        Order ID
                      </span>
                      <span className="text-xs font-bold font-mono text-stone-900">
                        #{String(order._id).toUpperCase()}
                      </span>
                    </div>

                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-3 py-1 rounded-full w-fit border flex items-center gap-1.5 ${meta.badgeClass}`}
                    >
                      <StatusIcon className="w-3.5 h-3.5" />
                      <span>{meta.label}</span>
                    </span>
                  </div>

                  {/* Refund / Status Note */}
                  <div className="bg-stone-50 border border-stone-200/80 rounded-2xl px-4 py-3 text-xs text-stone-700 font-medium">
                    {meta.helperText}
                    {order.status === "Refunded" && order.razorpayRefundId && (
                      <span className="block text-[11px] font-mono text-stone-500 mt-1">
                        Refund ID: {order.razorpayRefundId}
                      </span>
                    )}
                  </div>

                  {/* Products */}
                  <div className="space-y-3">
                    {order.products?.map((p, idx) => {
                      const productImg =
                        p.image || p.img || p.imgUrl || p.imageUrl;
                      return (
                        <div
                          key={idx}
                          className="flex items-center gap-4 bg-stone-50/70 p-3.5 rounded-2xl border border-stone-200/70"
                        >
                          {productImg ? (
                            <img
                              src={productImg}
                              alt={p.title || p.name || "Caseo Cover"}
                              className="w-16 h-16 rounded-xl object-cover border border-stone-200 bg-white shrink-0"
                            />
                          ) : (
                            <div className="w-16 h-16 bg-stone-200/70 rounded-xl flex items-center justify-center shrink-0">
                              <Package className="w-5 h-5 text-stone-400" />
                            </div>
                          )}

                          <div className="flex-1 min-w-0">
                            <h3 className="text-xs sm:text-sm font-bold text-stone-900 truncate">
                              {p.title || p.name || "Caseo Cover"}
                            </h3>
                            <p className="text-[11px] text-stone-500 mt-0.5">
                              Qty:{" "}
                              <strong className="text-stone-900">
                                {p.quantity || 1}
                              </strong>
                            </p>
                          </div>

                          <div className="text-right">
                            <span className="text-xs sm:text-sm font-black text-stone-900">
                              ₹
                              {Number(p.price || 0) *
                                Number(p.quantity || 1)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Address, Cancel Action & Total Footer */}
                  <div className="pt-3 border-t border-stone-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="flex items-start gap-2 text-stone-600">
                      <MapPin className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <span>
                        {deliveryAddress}{" "}
                        {deliveryPincode ? `- ${deliveryPincode}` : ""}
                      </span>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                      {!isTerminalStatus && (
                        <button
                          type="button"
                          disabled={isCancelDisabled || cancellingId === order._id}
                          onClick={() =>
                            openCancelModal(order, remainingMs, isTerminalStatus)
                          }
                          title={
                            isWithin30Min
                              ? "Cancel order within 30 minutes"
                              : CANCEL_POLICY_MESSAGE
                          }
                          className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all ${
                            isCancelDisabled
                              ? "bg-stone-100 text-stone-400 border-stone-200 cursor-not-allowed opacity-70"
                              : "bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200 cursor-pointer active:scale-95"
                          }`}
                        >
                          {cancellingId === order._id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {isWithin30Min ? "Cancel Order" : "Cancel Expired"}
                          </span>
                        </button>
                      )}

                      <div className="text-right">
                        <span className="text-stone-500 text-[11px]">
                          Total:
                        </span>
                        <strong className="text-stone-900 font-black text-base ml-1.5">
                          ₹{order.amount}
                        </strong>
                        <span className="text-[10px] text-stone-400 font-mono block">
                          {new Date(order.createdAt).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 30-Minute Cancellation Popup Modal */}
      {cancelPopup.open && (
        <div className="fixed inset-0 z-50 bg-stone-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                  <AlertCircle className="w-5 h-5 text-amber-700" />
                </div>
                <div>
                  <h2 className="text-sm font-serif font-bold text-stone-900">
                    Order Cancellation Policy
                  </h2>
                  <p className="text-[10px] font-mono text-stone-400 uppercase tracking-wider">
                    30-Minute Window
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setCancelPopup((prev) => ({ ...prev, open: false }))
                }
                aria-label="Close popup"
                className="p-1.5 rounded-xl text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs font-semibold text-stone-700 bg-stone-50 border border-stone-200/80 rounded-2xl p-3.5 leading-relaxed">
              {cancelPopup.message}
            </p>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  setCancelPopup((prev) => ({ ...prev, open: false }))
                }
                className="px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold cursor-pointer"
              >
                Keep Order
              </button>

              {cancelPopup.canConfirm && (
                <button
                  type="button"
                  disabled={Boolean(cancellingId)}
                  onClick={confirmCancelOrder}
                  className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-amber-400 text-xs font-bold cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  {cancellingId && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Confirm Cancel</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}