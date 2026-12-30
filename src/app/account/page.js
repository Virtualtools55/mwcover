// app/account/page.jsx
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Loader2,
  Phone,
  MapPin,
  Hash,
  LogOut,
  Edit3,
  Save,
  X,
  Sparkles,
  UserCheck,
  ShieldCheck,
  Navigation,
  AlertCircle,
} from "lucide-react";

const MAX_RADIUS_KM = 15;

export default function AccountPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Edit Mode States
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    mobile: "",
    pincode: "",
    address: "",
  });

  // 15 km hub radius GPS verification state
  const [checkingGps, setCheckingGps] = useState(false);
  const [gpsCoords, setGpsCoords] = useState(null); // { lat, lng, distanceKm }
  const [radiusCheck, setRadiusCheck] = useState({
    checked: false,
    serviceable: false,
    distanceKm: null,
    message: `Verify your GPS within ${MAX_RADIUS_KM} km of the main hub before saving.`,
  });

  useEffect(() => {
    async function fetchUserData() {
      try {
        const res = await fetch("/api/auth/me", {
          credentials: "include",
          cache: "no-store",
        });
        const json = await res.json();

        if (json.success) {
          setUser(json.user);
          setFormData({
            name: json.user.name || "",
            mobile: json.user.mobile || "",
            pincode: json.user.pincode || "",
            address: json.user.address || "",
          });

          const savedLoc = json.user.deliveryLocation;
          if (
            savedLoc &&
            typeof savedLoc.lat === "number" &&
            typeof savedLoc.lng === "number"
          ) {
            setGpsCoords({
              lat: savedLoc.lat,
              lng: savedLoc.lng,
              distanceKm: savedLoc.distanceKm ?? null,
            });
            const within =
              typeof savedLoc.distanceKm === "number"
                ? savedLoc.distanceKm <= MAX_RADIUS_KM
                : true;
            setRadiusCheck({
              checked: true,
              serviceable: within,
              distanceKm: savedLoc.distanceKm ?? null,
              message: within
                ? `Saved hub location verified (${savedLoc.distanceKm ?? "within"} km).`
                : `Saved location is outside ${MAX_RADIUS_KM} km. Refresh GPS to update.`,
            });
          }
        } else {
          router.push("/auth/signin");
        }
      } catch {
        router.push("/auth/signin");
      } finally {
        setLoading(false);
      }
    }

    fetchUserData();
  }, [router]);

  const verifyRadiusOnServer = async (lat, lng) => {
    const res = await fetch("/api/delivery/check-radius", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lat, lng }),
    });
    const json = await res.json().catch(() => null);

    const serviceable = Boolean(json?.serviceable);
    const distanceKm =
      typeof json?.distanceKm === "number" ? json.distanceKm : null;

    const status = {
      checked: true,
      serviceable,
      distanceKm,
      message:
        json?.message ||
        (serviceable
          ? `Within ${MAX_RADIUS_KM} km hub range.`
          : `Outside ${MAX_RADIUS_KM} km hub range.`),
    };

    setRadiusCheck(status);
    return { ...status, lat, lng };
  };

  const handleUseCurrentGps = () => {
    if (checkingGps) return;
    setError("");

    if (!navigator.geolocation) {
      setRadiusCheck({
        checked: true,
        serviceable: false,
        distanceKm: null,
        message: "GPS is not supported on this device or browser.",
      });
      return;
    }

    setCheckingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        try {
          const checked = await verifyRadiusOnServer(lat, lng);
          if (checked.serviceable) {
            setGpsCoords({ lat, lng, distanceKm: checked.distanceKm });
          } else {
            setGpsCoords(null);
          }
        } catch {
          setRadiusCheck({
            checked: true,
            serviceable: false,
            distanceKm: null,
            message: "Could not verify hub distance. Try again.",
          });
        } finally {
          setCheckingGps(false);
        }
      },
      (err) => {
        setCheckingGps(false);
        const msg =
          err.code === 1
            ? "Location permission denied. Allow GPS to update address within 15 km."
            : "Could not read GPS location. Move to an open area and retry.";
        setRadiusCheck({
          checked: true,
          serviceable: false,
          distanceKm: null,
          message: msg,
        });
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/auth/signin");
    } catch {
      setError("Failed to log out.");
    }
  };

  const handleUpdateSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    if (!gpsCoords || !radiusCheck.serviceable) {
      setError(
        `Address updates are only allowed within ${MAX_RADIUS_KM} km of our main hub. Tap "Use 15 km GPS" first.`
      );
      return;
    }

    setSaving(true);
    try {
      // Re-verify against hub on server before saving
      const freshCheck = await verifyRadiusOnServer(gpsCoords.lat, gpsCoords.lng);
      if (!freshCheck.serviceable) {
        setError(freshCheck.message);
        return;
      }

      const res = await fetch("/api/auth/update", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          ...formData,
          deliveryLocation: {
            lat: gpsCoords.lat,
            lng: gpsCoords.lng,
            distanceKm: freshCheck.distanceKm,
          },
        }),
      });
      const json = await res.json().catch(() => null);

      if (res.status === 401) {
        router.push("/auth/signin");
        return;
      }

      if (json?.success) {
        setUser(json.user);
        setIsEditing(false);
        setSuccessMsg("Profile & 15 km hub location updated.");
        setTimeout(() => setSuccessMsg(""), 3500);
      } else {
        setError(json?.error || "Failed to update profile.");
      }
    } catch {
      setError("Something went wrong while updating.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-white sm:bg-[#FAF9F5] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-amber-500" />
      </div>
    );
  }

  const canSaveEdit = !saving && !checkingGps && radiusCheck.serviceable && Boolean(gpsCoords);

  return (
    <div className="min-h-screen bg-white sm:bg-[#FAF9F5] text-neutral-900 px-3 sm:px-6 pt-4 sm:pt-12 pb-28 sm:pb-16 flex flex-col items-center justify-start selection:bg-amber-400 selection:text-black">
      <div className="w-full max-w-lg bg-white sm:rounded-3xl sm:border sm:border-neutral-200/80 p-4 sm:p-8 sm:shadow-xl sm:shadow-amber-500/5 relative overflow-hidden">
        {/* Top Header */}
        <div className="flex items-center justify-between mb-5 pb-4 border-b border-neutral-100">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/10 border border-amber-400/30 text-[10px] font-bold uppercase tracking-wider text-amber-800 mb-2">
              <Sparkles className="w-3 h-3 text-amber-500 fill-amber-500" />
              <span>Verified Profile</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-neutral-900">
              My Account
            </h1>
            <p className="text-[11px] sm:text-xs text-neutral-500 font-medium mt-0.5">
              Delivery updates restricted to {MAX_RADIUS_KM} km of main hub
            </p>
          </div>

          <div className="flex items-center gap-2">
            {!isEditing ? (
              <button
                onClick={() => {
                  setError("");
                  setIsEditing(true);
                }}
                className="flex items-center gap-1 px-3.5 py-2 bg-amber-400 hover:bg-amber-300 text-black font-bold text-xs rounded-xl transition-all shadow-sm active:scale-95 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Edit</span>
              </button>
            ) : (
              <button
                onClick={() => {
                  setError("");
                  setIsEditing(false);
                  setFormData({
                    name: user.name || "",
                    mobile: user.mobile || "",
                    pincode: user.pincode || "",
                    address: user.address || "",
                  });
                }}
                className="flex items-center gap-1 px-3.5 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 font-bold text-xs rounded-xl transition-all border border-neutral-200 active:scale-95 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            )}
            <button
              onClick={handleLogout}
              className="p-2 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl transition-all border border-rose-200 active:scale-95 cursor-pointer"
              title="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Status Messages */}
        {error && (
          <div className="mb-4 p-3.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl text-xs font-semibold flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
        {successMsg && (
          <div className="mb-4 p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl text-xs font-bold flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {user && !isEditing && (
          <div className="space-y-3.5">
            <div className="flex items-center gap-3.5 p-3.5 bg-neutral-50 rounded-2xl border border-neutral-200/80">
              <div className="w-11 h-11 rounded-xl bg-amber-400 text-black flex items-center justify-center font-black text-lg shrink-0 shadow-sm">
                {user.name ? user.name.charAt(0).toUpperCase() : "U"}
              </div>
              <div className="overflow-hidden">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-xs sm:text-sm font-black text-neutral-900 truncate">
                    {user.name}
                  </h2>
                  <UserCheck className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                </div>
                <p className="text-[11px] sm:text-xs text-neutral-500 truncate font-mono mt-0.5">
                  {user.email}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="p-3.5 bg-neutral-50 rounded-2xl border border-neutral-200/85">
                <div className="flex items-center gap-1.5 text-neutral-400 mb-1">
                  <Phone className="w-3.5 h-3.5 text-amber-500" />
                  <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                    Mobile Number
                  </span>
                </div>
                <p className="text-xs font-bold text-neutral-900 font-mono">
                  {user.mobile || "Not added"}
                </p>
              </div>

              <div className="p-3.5 bg-neutral-50 rounded-2xl border border-neutral-200/85">
                <div className="flex items-center gap-1.5 text-neutral-400 mb-1">
                  <Hash className="w-3.5 h-3.5 text-amber-500" />
                  <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                    Pincode
                  </span>
                </div>
                <p className="text-xs font-bold text-neutral-900 font-mono">
                  {user.pincode || "Not added"}
                </p>
              </div>
            </div>

            <div className="p-3.5 bg-neutral-50 rounded-2xl border border-neutral-200/85">
              <div className="flex items-center gap-1.5 text-neutral-400 mb-1">
                <MapPin className="w-3.5 h-3.5 text-amber-500" />
                <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                  Delivery Address
                </span>
              </div>
              <p className="text-xs font-semibold text-neutral-900 leading-relaxed">
                {user.address || "Not added"}
              </p>
              {user.deliveryLocation?.lat != null &&
                user.deliveryLocation?.lng != null && (
                  <p className="text-[10px] text-neutral-500 font-mono mt-1.5">
                    Hub GPS: {Number(user.deliveryLocation.lat).toFixed(5)},{" "}
                    {Number(user.deliveryLocation.lng).toFixed(5)}
                    {user.deliveryLocation.distanceKm != null
                      ? ` (${user.deliveryLocation.distanceKm} km from hub)`
                      : ""}
                  </p>
                )}
            </div>
          </div>
        )}

        {user && isEditing && (
          <form onSubmit={handleUpdateSubmit} className="space-y-3.5">
            {/* 15 km Hub Verification Box */}
            <div className="p-3.5 rounded-2xl bg-neutral-50 border border-neutral-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-neutral-800 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-amber-500" />
                  <span>15 km Hub Location Check</span>
                </span>
                <button
                  type="button"
                  onClick={handleUseCurrentGps}
                  disabled={checkingGps}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-neutral-900 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                >
                  {checkingGps ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Navigation className="w-3 h-3" />
                  )}
                  <span>{checkingGps ? "Checking..." : "Use 15 km GPS"}</span>
                </button>
              </div>
              <p
                className={`text-[11px] font-semibold leading-snug ${
                  !radiusCheck.checked
                    ? "text-neutral-500"
                    : radiusCheck.serviceable
                    ? "text-emerald-700"
                    : "text-rose-600"
                }`}
              >
                {radiusCheck.message}
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-neutral-800">
                Full Name
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
                required
                className="w-full bg-neutral-50 border border-neutral-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-neutral-900 focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 transition-all"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-neutral-800">
                  Mobile Number
                </label>
                <input
                  type="text"
                  value={formData.mobile}
                  onChange={(e) =>
                    setFormData({ ...formData, mobile: e.target.value })
                  }
                  required
                  className="w-full bg-neutral-50 border border-neutral-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-neutral-900 focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 transition-all font-mono"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-neutral-800">
                  Pincode
                </label>
                <input
                  type="text"
                  value={formData.pincode}
                  onChange={(e) =>
                    setFormData({ ...formData, pincode: e.target.value })
                  }
                  required
                  className="w-full bg-neutral-50 border border-neutral-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-neutral-900 focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 transition-all font-mono"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-neutral-800">
                Delivery Address
              </label>
              <textarea
                rows="3"
                value={formData.address}
                onChange={(e) =>
                  setFormData({ ...formData, address: e.target.value })
                }
                required
                className="w-full bg-neutral-50 border border-neutral-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-neutral-900 focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 transition-all resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={!canSaveEdit}
              className="w-full flex items-center justify-center gap-2 bg-amber-400 hover:bg-amber-300 text-black font-extrabold py-3 rounded-xl text-xs transition-all shadow-md active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer mt-3"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin text-black" />
              ) : (
                <Save className="w-4 h-4 stroke-[2.5]" />
              )}
              <span>
                {saving
                  ? "Syncing Profile..."
                  : radiusCheck.serviceable
                  ? "Save Changes (Within 15 km)"
                  : "Verify 15 km GPS to Save"}
              </span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}