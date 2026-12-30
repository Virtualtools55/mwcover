"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ShoppingBag,
  Trash2,
  Loader2,
  Zap,
  AlertCircle,
  CheckCircle2,
  MapPin,
  Navigation,
} from "lucide-react";
import { startRazorpayPayment } from "@/utils/payment";

const MIN_CART_ITEMS = 2;

export default function CartPage() {
  const router = useRouter();
  const [cart, setCart] = useState([]);
  const [loading, setLoading] = useState(true);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [toast, setToast] = useState({ show: false, message: "", type: "info" });

  // 15 km radius state
  const [coords, setCoords] = useState(null);
  const [checkingLocation, setCheckingLocation] = useState(false);
  const [radiusStatus, setRadiusStatus] = useState({
    checked: false,
    serviceable: false,
    distanceKm: null,
    message: "Tap 'Check My Location' to verify 15 km village delivery.",
  });

  const showToast = (message, type = "info") => {
    setToast({ show: true, message, type });
    setTimeout(() => {
      setToast({ show: false, message: "", type: "info" });
    }, 3000);
  };

  const fetchCartItems = async () => {
    try {
      const res = await fetch("/api/cart", { cache: "no-store" });

      if (res.status === 401) {
        router.push("/auth/signin");
        return;
      }

      const json = await res.json();
      if (json.success) {
        setCart(json.data);
      } else {
        showToast(json.error || "Failed to load cart.", "error");
      }
    } catch (err) {
      console.error("Failed to fetch cart:", err);
      showToast("Network error while loading cart.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCartItems();
  }, []);

  const verifyCoordsOnServer = async (lat, lng) => {
    const res = await fetch("/api/delivery/check-radius", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lat, lng }),
    });
    const json = await res.json();

    const nextStatus = {
      checked: true,
      serviceable: Boolean(json.serviceable),
      distanceKm: json.distanceKm ?? null,
      message:
        json.message ||
        "Delivery is only available within 15 km of our main point.",
    };

    setRadiusStatus(nextStatus);
    return nextStatus;
  };

  const handleCheckLocation = () => {
    if (checkingLocation) return;

    if (!navigator.geolocation) {
      setRadiusStatus({
        checked: true,
        serviceable: false,
        distanceKm: null,
        message: "Location is not supported on this phone or browser.",
      });
      return;
    }

    setCheckingLocation(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const nextCoords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setCoords(nextCoords);
        try {
          await verifyCoordsOnServer(nextCoords.lat, nextCoords.lng);
        } catch {
          setRadiusStatus({
            checked: true,
            serviceable: false,
            distanceKm: null,
            message: "Could not verify distance right now. Try again.",
          });
        } finally {
          setCheckingLocation(false);
        }
      },
      (err) => {
        setCheckingLocation(false);
        const msg =
          err.code === 1
            ? "Location permission denied. Please allow GPS to check 15 km delivery."
            : "Could not read your GPS location. Move to an open spot and retry.";
        setRadiusStatus({
          checked: true,
          serviceable: false,
          distanceKm: null,
          message: msg,
        });
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const removeItem = async (id) => {
    try {
      const res = await fetch(`/api/cart?id=${id}`, { method: "DELETE" });
      if (res.status === 401) {
        router.push("/auth/signin");
        return;
      }
      const json = await res.json();
      if (json.success) {
        fetchCartItems();
      } else {
        showToast(json.error || "Failed to remove item.", "error");
      }
    } catch (err) {
      console.error("Error removing item:", err);
      showToast("Something went wrong while removing item.", "error");
    }
  };

  const totalQuantity = cart.reduce((acc, item) => acc + (Number(item.quantity) || 1), 0);
  const isMinQuantityMet = totalQuantity >= MIN_CART_ITEMS;

  const subtotal = cart.reduce((acc, item) => {
    const price = Number(item.price) || 0;
    const qty = Number(item.quantity) || 1;
    return acc + price * qty;
  }, 0);

  const shipping = 0;
  const total = subtotal + shipping;

  const handleCartCheckout = async () => {
    if (!isMinQuantityMet) {
      showToast(`Add ${MIN_CART_ITEMS - totalQuantity} more item(s) to continue.`, "error");
      return;
    }
    if (cart.length === 0) return;

    if (!coords) {
      showToast("Please check your location for 15 km delivery first.", "error");
      return;
    }

    // Re-verify on server right before opening payment
    const freshCheck = await verifyCoordsOnServer(coords.lat, coords.lng);
    if (!freshCheck.serviceable) {
      showToast(freshCheck.message, "error");
      return;
    }

    const formattedProducts = cart.map((item) => ({
      productId: item.productId || item._id,
      title: item.title,
      price: Number(item.price) || 0,
      imageUrl: item.imageUrl,
      quantity: Number(item.quantity) || 1,
    }));

    setCheckoutLoading(true);
    try {
      const result = await startRazorpayPayment({
        products: formattedProducts,
        amount: total,
        deliveryLocation: {
          lat: coords.lat,
          lng: coords.lng,
          distanceKm: freshCheck.distanceKm,
        },
        router,
      });

      if (result && result.success === false) {
        showToast(result.error || "Checkout failed. Please check item availability.", "error");
        fetchCartItems();
      }
    } catch (err) {
      console.error("Checkout error:", err);
      showToast(err?.message || "Unable to start payment. Check stock and try again.", "error");
    } finally {
      setCheckoutLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-neutral-50 flex items-center justify-center text-xs font-bold text-neutral-600">
        Loading cart collection...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900 px-4 sm:px-8 py-10 pb-28 relative">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-2xl font-black mb-8">Your Cart Collection</h1>
        {cart.length === 0 ? (
          <div className="bg-white rounded-3xl p-12 text-center border border-neutral-200">
            <ShoppingBag className="w-12 h-12 text-neutral-300 mx-auto mb-3" />
            <p className="text-xs text-neutral-500 mb-4 font-bold">Your cart collection is empty.</p>
            <Link
              href="/"
              className="px-6 py-3 bg-neutral-900 text-white rounded-2xl text-xs font-bold inline-block"
            >
              Explore Drops
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 flex flex-col gap-4">
              {cart.map((item) => (
                <div
                  key={item._id}
                  className="bg-white rounded-2xl p-4 border border-neutral-200 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-4">
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      className="w-16 h-16 object-contain bg-neutral-100 rounded-xl p-1 shrink-0"
                    />
                    <div>
                      <h4 className="text-xs font-bold line-clamp-1">{item.title}</h4>
                      <p className="text-xs font-black mt-1">
                        ₹{item.price}{" "}
                        {item.quantity > 1 && (
                          <span className="text-[10px] text-neutral-400 font-normal">
                            × {item.quantity}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => removeItem(item._id)}
                    aria-label={`Remove ${item.title}`}
                    className="p-2 text-rose-500 hover:bg-rose-50 rounded-xl transition-colors shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="bg-white rounded-3xl border border-neutral-200 p-6 h-fit space-y-4">
              <h3 className="text-sm font-black pb-3 border-b border-neutral-100">Order Summary</h3>

              {/* 15 km Village Radius Check */}
              <div className="bg-neutral-50 border border-neutral-200 rounded-2xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[11px] font-bold text-neutral-800">
                    <MapPin className="w-3.5 h-3.5 text-neutral-700" />
                    <span>15 km Delivery Zone</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleCheckLocation}
                    disabled={checkingLocation}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-neutral-900 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                  >
                    {checkingLocation ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Navigation className="w-3 h-3" />
                    )}
                    <span>{checkingLocation ? "Checking..." : "Check My Location"}</span>
                  </button>
                </div>

                <p
                  className={`text-[11px] font-semibold leading-snug ${
                    !radiusStatus.checked
                      ? "text-neutral-500"
                      : radiusStatus.serviceable
                      ? "text-emerald-700"
                      : "text-rose-600"
                  }`}
                >
                  {radiusStatus.message}
                </p>
              </div>

              {!isMinQuantityMet && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 flex items-start gap-2.5 text-amber-800 text-[11px] font-semibold leading-relaxed">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    Add {MIN_CART_ITEMS - totalQuantity} more item(s) to unlock checkout (Min MOQ:{" "}
                    {MIN_CART_ITEMS} items).
                  </span>
                </div>
              )}

              <div className="flex justify-between text-xs">
                <span>Total Items</span>
                <span className="font-bold">{totalQuantity}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span>Subtotal</span>
                <span className="font-bold">₹{subtotal}</span>
              </div>
              <div className="flex justify-between text-xs pb-3 border-b border-neutral-100">
                <span>Shipping</span>
                <span className="font-bold text-emerald-600">FREE</span>
              </div>
              <div className="flex justify-between text-sm font-black mb-4">
                <span>Total</span>
                <span>₹{total}</span>
              </div>

              <button
                onClick={handleCartCheckout}
                disabled={checkoutLoading || !radiusStatus.serviceable}
                className="w-full py-3.5 bg-neutral-900 hover:bg-neutral-800 text-white rounded-2xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {checkoutLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                ) : (
                  <>
                    <Zap className="w-4 h-4 text-yellow-400 fill-yellow-400" />
                    <span>
                      {radiusStatus.serviceable
                        ? "Proceed to Pay"
                        : "Outside 15 km / Check GPS"}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Screen Centered Modern Custom Toast Notification */}
      <div
        className={`fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 transition-all duration-300 transform ${
          toast.show
            ? "opacity-100 scale-100 pointer-events-auto"
            : "opacity-0 scale-90 pointer-events-none"
        }`}
      >
        <div className="bg-neutral-900/95 backdrop-blur-md text-white px-6 py-4 rounded-3xl shadow-2xl border border-neutral-800 flex items-center gap-3.5 max-w-sm w-[90vw]">
          <div
            className={`w-8 h-8 rounded-2xl flex items-center justify-center shrink-0 ${
              toast.type === "error" ? "bg-rose-500" : "bg-amber-400"
            }`}
          >
            {toast.type === "error" ? (
              <AlertCircle className="w-5 h-5 text-white stroke-[2.5]" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-black stroke-[2.5]" />
            )}
          </div>
          <span className="text-xs sm:text-sm font-semibold tracking-wide text-neutral-100 line-clamp-2">
            {toast.message}
          </span>
        </div>
      </div>
    </div>
  );
}