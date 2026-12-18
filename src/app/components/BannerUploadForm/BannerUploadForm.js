"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  UploadCloud,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ImagePlus,
  Trash2,
  Layers,
  ExternalLink,
  RefreshCw,
  Ruler,
  X,
} from "lucide-react";

const DESKTOP_SPEC = { width: 1600, height: 700, label: "1600 × 700 px (Wide Hero)" };
const MOBILE_SPEC = { width: 1200, height: 800, label: "1200 × 800 px (Mobile Safe)" };
const MAX_FILE_BYTES = 5 * 1024 * 1024;

export default function BannerUploadForm({ onSuccess }) {
  const [title, setTitle] = useState("");
  const [redirectUrl, setRedirectUrl] = useState("/collections");
  const [order, setOrder] = useState("1");

  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [imgMeta, setImgMeta] = useState(null);

  const [mobileFile, setMobileFile] = useState(null);
  const [mobilePreviewUrl, setMobilePreviewUrl] = useState("");
  const [mobileImgMeta, setMobileImgMeta] = useState(null);

  const desktopInputRef = useRef(null);
  const mobileInputRef = useRef(null);

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const [banners, setBanners] = useState([]);
  const [loadingBanners, setLoadingBanners] = useState(true);
  const [deletingId, setDeletingId] = useState(null);

  const fetchBanners = useCallback(async ({ showError = true } = {}) => {
    setLoadingBanners(true);
    try {
      const res = await fetch("/api/banners", { cache: "no-store" });
      const data = await res.json();
      if (res.ok && data.success) {
        const list = Array.isArray(data.banners)
          ? data.banners
          : Array.isArray(data.data)
          ? data.data
          : [];
        setBanners([...list].sort((a, b) => (a.order ?? 99) - (b.order ?? 99)));
      }
    } catch {
      if (showError) {
        setFeedback({ type: "error", text: "Failed to load saved banner slides." });
      }
    } finally {
      setLoadingBanners(false);
    }
  }, []);

  useEffect(() => {
    fetchBanners();
  }, [fetchBanners]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      if (mobilePreviewUrl) URL.revokeObjectURL(mobilePreviewUrl);
    };
  }, [previewUrl, mobilePreviewUrl]);

  const inspectImage = (selectedFile, url, setter) => {
    const img = new Image();
    img.onload = () => {
      setter({
        width: img.naturalWidth,
        height: img.naturalHeight,
        kb: Math.round(selectedFile.size / 1024),
      });
    };
    img.src = url;
  };

  const clearDesktopFile = () => {
    setFile(null);
    setImgMeta(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl("");
    }
    if (desktopInputRef.current) desktopInputRef.current.value = "";
  };

  const clearMobileFile = () => {
    setMobileFile(null);
    setMobileImgMeta(null);
    if (mobilePreviewUrl) {
      URL.revokeObjectURL(mobilePreviewUrl);
      setMobilePreviewUrl("");
    }
    if (mobileInputRef.current) mobileInputRef.current.value = "";
  };

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0] || null;
    setFeedback({ type: "", text: "" });
    clearDesktopFile();

    if (!selected) return;
    if (selected.size > MAX_FILE_BYTES) {
      setFeedback({ type: "error", text: "Desktop banner must be 5 MB or smaller." });
      return;
    }

    setFile(selected);
    const url = URL.createObjectURL(selected);
    setPreviewUrl(url);
    inspectImage(selected, url, setImgMeta);
  };

  const handleMobileFileChange = (e) => {
    const selected = e.target.files?.[0] || null;
    setFeedback({ type: "", text: "" });
    clearMobileFile();

    if (!selected) return;
    if (selected.size > MAX_FILE_BYTES) {
      setFeedback({ type: "error", text: "Mobile banner must be 5 MB or smaller." });
      return;
    }

    setMobileFile(selected);
    const url = URL.createObjectURL(selected);
    setMobilePreviewUrl(url);
    inspectImage(selected, url, setMobileImgMeta);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) {
      setFeedback({ type: "error", text: "Please choose a desktop banner image first." });
      return;
    }

    setSubmitting(true);
    setFeedback({ type: "", text: "" });

    try {
      const formData = new FormData();
      formData.append("image", file);
      if (mobileFile) formData.append("mobileImage", mobileFile);
      formData.append("title", title);
      formData.append("redirectUrl", redirectUrl);
      formData.append("order", order);

      const res = await fetch("/api/banners", { method: "POST", body: formData });
      const data = await res.json();

      if (!res.ok || !data.success) {
        setFeedback({ type: "error", text: data.error || "Failed to upload banner slide." });
        return;
      }

      setFeedback({ type: "success", text: "Banner saved to ImageKit (/sliderbanner) & MongoDB." });
      setTitle("");
      setRedirectUrl("/collections");
      setOrder("1");
      clearDesktopFile();
      clearMobileFile();

      await fetchBanners({ showError: false });
      onSuccess?.(data.banner);
    } catch {
      setFeedback({ type: "error", text: "Network error while uploading banner." });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (banner) => {
    const id = banner._id || banner.id;
    if (!id) return;

    setDeletingId(id);
    setFeedback({ type: "", text: "" });

    try {
      const res = await fetch(`/api/banners/${id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileId: banner.fileId || banner.imageKitFileId || "",
          mobileFileId: banner.mobileFileId || "",
        }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        setFeedback({ type: "error", text: data.error || "Failed to delete banner slide." });
        return;
      }

      setBanners((prev) => prev.filter((item) => (item._id || item.id) !== id));
      setFeedback({ type: "success", text: "Banner deleted from ImageKit & MongoDB." });
    } catch {
      setFeedback({ type: "error", text: "Network error while deleting banner." });
    } finally {
      setDeletingId(null);
    }
  };

  const isWideEnough = imgMeta && imgMeta.width >= 1200 && imgMeta.height >= 500;

  return (
    <div className="w-full max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT SIDE: Upload Form */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-5 w-full bg-[#111111] border border-zinc-800/90 rounded-2xl sm:rounded-3xl p-4 sm:p-6 text-zinc-100 shadow-xl space-y-5"
      >
        <div className="flex items-center gap-3 pb-4 border-b border-zinc-800/80">
          <div className="w-8 h-8 rounded-full bg-yellow-400/15 border border-yellow-400/40 flex items-center justify-center text-yellow-400 shrink-0">
            <ImagePlus className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
              Upload Home Slider Banner
            </h2>
            <p className="text-[11px] text-zinc-400 truncate">
              ImageKit <span className="font-mono text-yellow-400/90">/sliderbanner</span> • MongoDB{" "}
              <span className="font-mono text-yellow-400/90">bannerslider</span>
            </p>
          </div>
        </div>

        {/* Size Guide Box */}
        <div className="rounded-xl bg-[#181818] border border-yellow-400/25 p-3 space-y-1.5 text-[11px]">
          <div className="flex items-center gap-1.5 font-bold text-yellow-400">
            <Ruler className="w-3.5 h-3.5" />
            <span>Recommended Slider Image Sizes</span>
          </div>
          <p className="text-zinc-300">
            Desktop: <span className="font-mono text-white">{DESKTOP_SPEC.label}</span>
          </p>
          <p className="text-zinc-400">
            Mobile (optional): <span className="font-mono text-zinc-200">{MOBILE_SPEC.label}</span>{" "}
            — keeps text &amp; products crisp without cropping.
          </p>
        </div>

        {feedback.text && (
          <div
            className={`flex items-center gap-2.5 px-4 py-3 rounded-xl text-xs font-semibold border ${
              feedback.type === "error"
                ? "bg-red-950/50 border-red-500/40 text-red-300"
                : "bg-yellow-400/10 border-yellow-400/40 text-yellow-300"
            }`}
          >
            {feedback.type === "error" ? (
              <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-yellow-400" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2 space-y-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-yellow-400">
              Banner Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. MagSafe Armor Drop"
              className="w-full rounded-xl border border-zinc-800 bg-[#181818] px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-yellow-400 transition-colors"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-yellow-400">
              Order (1–3)
            </label>
            <input
              type="number"
              min="1"
              max="3"
              value={order}
              onChange={(e) => setOrder(e.target.value)}
              className="w-full rounded-xl border border-zinc-800 bg-[#181818] px-4 py-3 text-sm text-white focus:outline-none focus:border-yellow-400 transition-colors"
            />
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-[11px] font-bold uppercase tracking-wider text-yellow-400">
            Redirect URL
          </label>
          <input
            type="text"
            value={redirectUrl}
            onChange={(e) => setRedirectUrl(e.target.value)}
            placeholder="/collections/mobile-covers"
            className="w-full rounded-xl border border-zinc-800 bg-[#181818] px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-yellow-400 transition-colors"
          />
        </div>

        {/* Desktop Banner File */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-yellow-400">
              Desktop Banner (1600×700)
            </label>
            {imgMeta && (
              <span
                className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
                  isWideEnough
                    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                    : "bg-amber-400/15 text-amber-300 border border-amber-400/30"
                }`}
              >
                {imgMeta.width}×{imgMeta.height}px • {imgMeta.kb}KB
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-[#181818] p-2.5">
            <label className="inline-flex items-center justify-center px-3.5 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-yellow-400 text-xs font-bold cursor-pointer transition-colors shrink-0">
              <span>Choose file</span>
              <input
                ref={desktopInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
            <span className="text-xs text-zinc-400 truncate flex-1 min-w-0">
              {file ? file.name : "No file chosen"}
            </span>
            {file && (
              <button
                type="button"
                onClick={clearDesktopFile}
                title="Clear desktop image"
                className="p-1.5 rounded-lg bg-zinc-900 hover:bg-red-950 text-zinc-400 hover:text-red-300 border border-zinc-700 cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Optional Mobile Banner File */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300">
              Mobile Banner (Optional, 1200×800)
            </label>
            {mobileImgMeta && (
              <span className="text-[10px] font-mono text-zinc-300">
                {mobileImgMeta.width}×{mobileImgMeta.height}px • {mobileImgMeta.kb}KB
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-[#181818] p-2.5">
            <label className="inline-flex items-center justify-center px-3.5 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold cursor-pointer transition-colors shrink-0">
              <span>Choose mobile</span>
              <input
                ref={mobileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleMobileFileChange}
                className="hidden"
              />
            </label>
            <span className="text-xs text-zinc-400 truncate flex-1 min-w-0">
              {mobileFile ? mobileFile.name : "Uses desktop image if skipped"}
            </span>
            {mobileFile && (
              <button
                type="button"
                onClick={clearMobileFile}
                title="Clear mobile image"
                className="p-1.5 rounded-lg bg-zinc-900 hover:bg-red-950 text-zinc-400 hover:text-red-300 border border-zinc-700 cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Separate Previews for Desktop & Mobile */}
        {(previewUrl || mobilePreviewUrl) && (
          <div className="space-y-3">
            {previewUrl && (
              <div className="rounded-2xl overflow-hidden border border-zinc-800 bg-[#0b0b0b]">
                <div className="relative aspect-[16/7]">
                  <img
                    key={previewUrl}
                    src={previewUrl}
                    alt="Desktop banner preview"
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/85 border border-yellow-400/50 text-yellow-400 text-[10px] font-bold uppercase tracking-wide">
                    Desktop
                  </span>
                  <button
                    type="button"
                    onClick={clearDesktopFile}
                    aria-label="Delete desktop preview"
                    className="absolute top-2 right-2 px-2 py-1 rounded-lg bg-black/85 hover:bg-red-900 border border-zinc-700 text-zinc-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    <span>Delete</span>
                  </button>
                </div>
                <div className="px-3 py-1.5 text-[10px] font-mono text-zinc-400 flex items-center justify-between border-t border-zinc-800/80">
                  <span className="truncate max-w-[60%]">{file?.name}</span>
                  <span>
                    {imgMeta ? `${imgMeta.width}×${imgMeta.height}px • ${imgMeta.kb}KB` : "Loading..."}
                  </span>
                </div>
              </div>
            )}

            {mobilePreviewUrl && (
              <div className="rounded-2xl overflow-hidden border border-zinc-800 bg-[#0b0b0b]">
                <div className="relative aspect-[4/3]">
                  <img
                    key={mobilePreviewUrl}
                    src={mobilePreviewUrl}
                    alt="Mobile banner preview"
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/85 border border-sky-400/50 text-sky-300 text-[10px] font-bold uppercase tracking-wide">
                    Mobile
                  </span>
                  <button
                    type="button"
                    onClick={clearMobileFile}
                    aria-label="Delete mobile preview"
                    className="absolute top-2 right-2 px-2 py-1 rounded-lg bg-black/85 hover:bg-red-900 border border-zinc-700 text-zinc-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    <span>Delete</span>
                  </button>
                </div>
                <div className="px-3 py-1.5 text-[10px] font-mono text-zinc-400 flex items-center justify-between border-t border-zinc-800/80">
                  <span className="truncate max-w-[60%]">{mobileFile?.name}</span>
                  <span>
                    {mobileImgMeta
                      ? `${mobileImgMeta.width}×${mobileImgMeta.height}px • ${mobileImgMeta.kb}KB`
                      : "Loading..."}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-3.5 px-5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-black text-xs sm:text-sm font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.99] disabled:opacity-50"
        >
          {submitting ? (
            <Loader2 className="w-4 h-4 animate-spin text-black" />
          ) : (
            <UploadCloud className="w-4 h-4 text-black" />
          )}
          <span>{submitting ? "Uploading Banner..." : "Save Banner Slide"}</span>
        </button>
      </form>

      {/* RIGHT SIDE: All Slides List */}
      <section className="lg:col-span-7 w-full bg-[#111111] border border-zinc-800/90 rounded-2xl sm:rounded-3xl p-4 sm:p-6 text-zinc-100 shadow-xl space-y-5">
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-zinc-800/80">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-yellow-400/15 border border-yellow-400/40 flex items-center justify-center text-yellow-400 shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
                Active Slider Banners ({banners.length})
              </h2>
              <p className="text-[11px] text-zinc-400">
                Delete removes the file from ImageKit and record from MongoDB
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => fetchBanners()}
            disabled={loadingBanners}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-semibold text-zinc-200 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingBanners ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>

        {loadingBanners ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2 text-zinc-400 text-xs">
            <Loader2 className="w-5 h-5 animate-spin text-yellow-400" />
            <span>Loading banner slides...</span>
          </div>
        ) : banners.length === 0 ? (
          <div className="py-12 text-center border border-dashed border-zinc-800 rounded-2xl text-xs text-zinc-400">
            No banner slides uploaded yet. Use the form on the left to add one.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {banners.map((banner) => {
              const id = banner._id || banner.id;
              const isDeleting = deletingId === id;
              const imageSrc = banner.imageUrl || banner.url || banner.image;

              return (
                <div
                  key={id}
                  className="bg-[#181818] border border-zinc-800 rounded-2xl overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="space-y-2 p-2.5 bg-[#0b0b0b]">
                      <div className="relative aspect-[16/7] rounded-xl overflow-hidden border border-zinc-800">
                        <img
                          src={imageSrc}
                          alt={banner.title || "Desktop banner"}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/85 border border-yellow-400/50 text-yellow-400 text-[10px] font-bold uppercase">
                          Order #{banner.order ?? "-"} • Desktop
                        </span>
                      </div>

                      {banner.mobileImageUrl && (
                        <div className="relative aspect-[16/9] rounded-xl overflow-hidden border border-sky-500/30">
                          <img
                            src={banner.mobileImageUrl}
                            alt={`${banner.title || "Banner"} mobile`}
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/85 border border-sky-400/50 text-sky-300 text-[10px] font-bold uppercase">
                            Mobile
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="p-3.5 space-y-1.5">
                      <h3 className="text-sm font-bold text-white truncate">
                        {banner.title || "Untitled Slide"}
                      </h3>
                      {banner.redirectUrl && (
                        <p className="text-[11px] text-zinc-400 flex items-center gap-1 truncate">
                          <ExternalLink className="w-3 h-3 text-yellow-400/80 shrink-0" />
                          <span className="truncate">{banner.redirectUrl}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-3.5 pb-3.5">
                    <button
                      type="button"
                      onClick={() => handleDelete(banner)}
                      disabled={isDeleting}
                      className="w-full py-2 px-3 rounded-xl bg-red-950/60 hover:bg-red-900/70 border border-red-500/40 text-red-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isDeleting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                      <span>{isDeleting ? "Deleting..." : "Delete Slide"}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}