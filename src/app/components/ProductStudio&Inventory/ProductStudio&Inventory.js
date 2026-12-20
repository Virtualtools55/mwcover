"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Upload,
  Loader2,
  RefreshCw,
  Check,
  Minus,
  Plus,
  Package,
  Trash2,
  X,
} from "lucide-react";

const CATEGORIES_LIST = [
  {
    group: "Mobile Covers",
    items: [{ label: "Mobile Covers", value: "mobile-cover" }],
  },
  {
    group: "Charging",
    items: [
      { label: "Micro cable", value: "micro-cable" },
      { label: "Type-C Cable", value: "type-c-cable" },
      { label: "Lightning Cable", value: "lightning-cable" },
      { label: "Fast Charger", value: "fast-charger" },
      { label: "Wireless Charger", value: "wireless-charger" },
      { label: "Car Charger", value: "car-charger" },
      { label: "Multi-port Charger", value: "multi-port-charger" },
      { label: "Keypad Phones Charger", value: "keypad-phones-charger" },
    ],
  },
  {
    group: "Audio",
    items: [
      { label: "TWS Earbuds", value: "tws-earbuds" },
      { label: "Neckband", value: "neckband" },
      { label: "Wired Earphones", value: "wired-earphones" },
      { label: "Bluetooth Headphones", value: "bluetooth-headphones" },
      { label: "Portable Speaker", value: "portable-speaker" },
      { label: "AUX Cable", value: "aux-cable" },
    ],
  },
  {
    group: "Power & Battery",
    items: [
      { label: "Power Bank", value: "power-bank" },
      { label: "Battery", value: "battery" },
      { label: "Battery Charger", value: "battery-charger" },
      { label: "Wireless Power Bank", value: "wireless-power-bank" },
    ],
  },
  {
    group: "Stands & Holders",
    items: [
      { label: "Desk Mobile Stand", value: "desk-mobile-stand" },
      { label: "Car Mobile Holder", value: "car-mobile-holder" },
      { label: "Bike Mobile Holder", value: "bike-mobile-holder" },
      { label: "Magnetic Holder", value: "magnetic-holder" },
      { label: "Flexible Mobile Stand", value: "flexible-mobile-stand" },
    ],
  },
  {
    group: "Adapters & Converters",
    items: [
      { label: "OTG Cable", value: "otg-cable" },
      { label: "Type-C to USB Converter", value: "type-c-to-usb-converter" },
      {
        label: "Type-C to 3.5mm Converter",
        value: "type-c-to-3.5mm-converter",
      },
      { label: "HDMI Adapter", value: "hdmi-adapter" },
      { label: "USB Hub", value: "usb-hub" },
      { label: "Card Reader", value: "card-reader" },
    ],
  },
  {
    group: "Smart Gadgets",
    items: [
      { label: "Smartwatch", value: "smartwatch" },
      { label: "Fitness Band", value: "fitness-band" },
      { label: "Smart Tag", value: "smart-tag" },
      { label: "Bluetooth Tracker", value: "bluetooth-tracker" },
      { label: "Smart LED Gadgets", value: "smart-led-gadgets" },
    ],
  },
  {
    group: "Vlogging & Photography",
    items: [
      { label: "Selfie Stick", value: "selfie-stick" },
      { label: "Tripod", value: "tripod" },
      { label: "Ring Light", value: "ring-light" },
      { label: "Mobile Lens", value: "mobile-lens" },
      { label: "Phone Camera Accessories", value: "phone-camera-accessories" },
    ],
  },
  {
    group: "Gaming",
    items: [
      { label: "Mobile Gaming Controller", value: "mobile-gaming-controller" },
      { label: "Gaming Trigger", value: "gaming-trigger" },
      { label: "Gaming Finger Sleeve", value: "gaming-finger-sleeve" },
      { label: "Mobile Cooling Fan", value: "mobile-cooling-fan" },
      { label: "Gaming Headphones", value: "gaming-headphones" },
    ],
  },
  {
    group: "Phones",
    items: [{ label: "Keypad Phones", value: "keypad-phones" }],
  },
];

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5MB

function getSafeImageUrl(url) {
  if (typeof url !== "string" || !url.trim()) return "/placeholder.png";
  const trimmed = url.trim();
  if (
    trimmed.startsWith("/") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://")
  ) {
    return trimmed;
  }
  return "/placeholder.png";
}

function parseStrictNonNegativeInt(value) {
  if (typeof value === "number") {
    return Number.isInteger(value) && value >= 0 ? value : null;
  }
  const str = String(value ?? "").trim();
  if (!/^\d+$/.test(str)) return null;
  const num = Number(str);
  return Number.isSafeInteger(num) && num >= 0 ? num : null;
}

export default function AddProductForm({ onProductAdded }) {
  // Section 1: Upload Form state
  const [title, setTitle] = useState("");
  const [originalPrice, setOriginalPrice] = useState("");
  const [price, setPrice] = useState("");
  const [quantity, setQuantity] = useState("10");
  const [category, setCategory] = useState("mobile-cover");
  const [image, setImage] = useState(null);
  const [loading, setLoading] = useState(false);

  // Section 2: Inventory state
  const [products, setProducts] = useState([]);
  const [listLoading, setListLoading] = useState(true);
  const [qtyDrafts, setQtyDrafts] = useState({});
  const [savingId, setSavingId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [search, setSearch] = useState("");

  const [banner, setBanner] = useState({ type: "", text: "" });

  const setNotice = (type, text) => setBanner({ type, text });

  const syncDrafts = (list) => {
    const map = {};
    for (const p of list) {
      const id = p?._id || p?.id;
      if (id) map[id] = String(Math.max(0, Number(p.quantity ?? 0)));
    }
    setQtyDrafts(map);
  };

  const fetchProducts = useCallback(async () => {
    try {
      setListLoading(true);
      let res = await fetch("/api/products", { cache: "no-store" });
      if (!res.ok)
        res = await fetch("/api/admin/fetchProducts", { cache: "no-store" });
      const data = await res.json();

      const list = Array.isArray(data?.data)
        ? data.data
        : Array.isArray(data?.products)
          ? data.products
          : Array.isArray(data)
            ? data
            : [];

      setProducts(list);
      syncDrafts(list);
    } catch (err) {
      console.error("Failed to fetch inventory:", err);
      setNotice("error", "Could not load products.");
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const handleImageChange = (e) => {
    const file = e.target.files?.[0] || null;
    if (!file) {
      setImage(null);
      return;
    }
    if (!file.type.startsWith("image/")) {
      setNotice("error", "Only image files are allowed.");
      e.target.value = "";
      setImage(null);
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setNotice("error", "Image size must be 5MB or less.");
      e.target.value = "";
      setImage(null);
      return;
    }
    setImage(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    const cleanTitle = title.trim();
    const mrp = Number(originalPrice);
    const sell = Number(price);
    const parsedQty = parseStrictNonNegativeInt(quantity);

    if (
      !cleanTitle ||
      !category ||
      !image ||
      Number.isNaN(mrp) ||
      Number.isNaN(sell)
    ) {
      setNotice("error", "Please fill out all fields with valid values.");
      return;
    }
    if (mrp < 0 || sell < 0) {
      setNotice("error", "Prices cannot be negative.");
      return;
    }
    if (parsedQty === null) {
      setNotice("error", "Quantity must be 0 or a whole number.");
      return;
    }

    setLoading(true);
    setNotice("", "");

    try {
      const formData = new FormData();
      formData.append("title", cleanTitle);
      formData.append("originalPrice", String(mrp));
      formData.append("price", String(sell));
      formData.append("quantity", String(parsedQty));
      formData.append("category", category);
      formData.append("image", image);

      const res = await fetch("/api/products", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();

      if (res.ok && data.success) {
        setNotice("success", "Product added successfully!");
        setTitle("");
        setOriginalPrice("");
        setPrice("");
        setQuantity("10");
        setCategory("mobile-cover");
        setImage(null);
        e.target.reset();

        if (data.data) {
          const created = data.data;
          const createdId = created._id || created.id;
          setProducts((prev) => [created, ...prev]);
          if (createdId) {
            setQtyDrafts((prev) => ({
              ...prev,
              [createdId]: String(
                Math.max(0, Number(created.quantity ?? parsedQty)),
              ),
            }));
          }
        } else {
          fetchProducts();
        }

        if (onProductAdded) onProductAdded(data.data);
      } else {
        setNotice("error", data.error || "Failed to add product.");
      }
    } catch (err) {
      console.error(err);
      setNotice("error", "Something went wrong while uploading.");
    } finally {
      setLoading(false);
    }
  };

  const adjustDraft = (id, delta) => {
    setQtyDrafts((prev) => {
      const current = parseStrictNonNegativeInt(prev[id]) ?? 0;
      const next = Math.max(0, current + delta);
      return { ...prev, [id]: String(next) };
    });
  };

  const handleSaveQuantity = async (product) => {
    const id = product?._id || product?.id;
    if (!id || savingId === id) return;

    const nextQty = parseStrictNonNegativeInt(qtyDrafts[id]);
    if (nextQty === null) {
      setNotice("error", "Quantity must be 0 or a whole number.");
      return;
    }

    setSavingId(id);
    setNotice("", "");

    try {
      const res = await fetch(
        `/api/products/${encodeURIComponent(String(id))}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ quantity: nextQty }),
        },
      );
      const json = await res.json();

      if (res.ok && json.success) {
        const updatedQty = Math.max(0, Number(json.data?.quantity ?? nextQty));
        setProducts((prev) =>
          prev.map((item) =>
            (item._id || item.id) === id
              ? { ...item, quantity: updatedQty }
              : item,
          ),
        );
        setQtyDrafts((prev) => ({ ...prev, [id]: String(updatedQty) }));
        setNotice(
          "success",
          `Updated "${product.title}" stock to ${updatedQty}.`,
        );
      } else {
        setNotice("error", json.error || "Failed to update quantity.");
      }
    } catch (err) {
      console.error("Failed to update quantity:", err);
      setNotice("error", "Something went wrong while updating stock.");
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteProduct = async (product) => {
    const id = product?._id || product?.id;
    if (!id || deletingId === id) return;

    setDeletingId(id);
    setNotice("", "");

    try {
      const res = await fetch(
        `/api/products/${encodeURIComponent(String(id))}`,
        {
          method: "DELETE",
        },
      );
      const json = await res.json();

      if (res.ok && json.success) {
        setProducts((prev) =>
          prev.filter((item) => (item._id || item.id) !== id),
        );
        setQtyDrafts((prev) => {
          const copy = { ...prev };
          delete copy[id];
          return copy;
        });
        setConfirmDeleteId(null);
        setNotice("success", `Deleted "${product.title}".`);
      } else {
        setNotice("error", json.error || "Failed to delete product.");
      }
    } catch (err) {
      console.error("Failed to delete product:", err);
      setNotice("error", "Something went wrong while deleting.");
    } finally {
      setDeletingId(null);
    }
  };

  const filteredProducts = products.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (p.title && p.title.toLowerCase().includes(q)) ||
      (p.category && p.category.toLowerCase().includes(q))
    );
  });

  return (
    <div className="w-full space-y-4">
      {banner.text && (
        <div
          className={`px-4 py-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-3 ${
            banner.type === "success"
              ? "bg-emerald-950/60 text-emerald-300 border border-emerald-800/60"
              : "bg-rose-950/60 text-rose-300 border border-rose-800/60"
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setNotice("", "")}
            className="text-current/70 hover:text-current cursor-pointer"
            aria-label="Dismiss message"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 2-Section Responsive Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Section 1: Upload Product */}
        <section className="lg:col-span-5 bg-neutral-950/70 border border-neutral-800 rounded-2xl p-4 sm:p-5">
          <h2 className="text-sm font-black uppercase tracking-wider text-yellow-400 mb-4">
            1. Upload Product
          </h2>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
                Product Title
              </label>
              <input
                type="text"
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Matte Black Minimal Case / Fast Charger"
                className="w-full px-4 py-3 rounded-xl bg-neutral-900 border border-neutral-700 text-white placeholder-neutral-500 focus:outline-none focus:border-yellow-400 text-sm transition-colors"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-yellow-400 mb-1.5">
                Select Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-neutral-900 border border-neutral-700 text-white focus:outline-none focus:border-yellow-400 text-sm transition-colors cursor-pointer"
                required
              >
                {CATEGORIES_LIST.map((groupObj, idx) => (
                  <optgroup
                    key={idx}
                    label={groupObj.group}
                    className="bg-neutral-900 text-yellow-400 font-bold"
                  >
                    {groupObj.items.map((item) => (
                      <option
                        key={item.value}
                        value={item.value}
                        className="bg-neutral-900 text-white font-normal"
                      >
                        {item.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-neutral-400 mb-1.5 line-through">
                  Original MRP (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  value={originalPrice}
                  onChange={(e) => setOriginalPrice(e.target.value)}
                  placeholder="999"
                  className="w-full px-4 py-3 rounded-xl bg-neutral-900 border border-neutral-700 text-white placeholder-neutral-500 focus:outline-none focus:border-yellow-400 text-sm transition-colors"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-yellow-400 mb-1.5">
                  Selling Price (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="499"
                  className="w-full px-4 py-3 rounded-xl bg-neutral-900 border border-neutral-700 text-white placeholder-neutral-500 focus:outline-none focus:border-yellow-400 text-sm transition-colors"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-yellow-400 mb-1.5">
                Stock Quantity (Units)
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="10"
                className="w-full px-4 py-3 rounded-xl bg-neutral-900 border border-neutral-700 text-white placeholder-neutral-500 focus:outline-none focus:border-yellow-400 text-sm transition-colors"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
                Product Image (Max 5MB)
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={handleImageChange}
                className="w-full text-xs text-neutral-400 file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-neutral-800 file:text-yellow-400 hover:file:bg-neutral-700 cursor-pointer border border-neutral-700 rounded-xl bg-neutral-900 p-1"
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-1 w-full py-3.5 bg-yellow-400 hover:bg-yellow-300 text-neutral-950 rounded-xl font-bold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 disabled:opacity-50 shadow-lg cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Uploading to ImageKit...</span>
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  <span>Save Product</span>
                </>
              )}
            </button>
          </form>
        </section>

        {/* Section 2: Products, Stock Update & Delete */}
        <section className="lg:col-span-7 bg-neutral-950/70 border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-yellow-400" />
              <h2 className="text-sm font-black uppercase tracking-wider text-white">
                2. Manage Products ({products.length})
              </h2>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title or category..."
                className="flex-1 sm:w-52 px-3 py-2 rounded-xl bg-neutral-900 border border-neutral-700 text-white placeholder-neutral-500 text-xs focus:outline-none focus:border-yellow-400"
              />
              <button
                type="button"
                onClick={fetchProducts}
                disabled={listLoading}
                className="p-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-300 cursor-pointer shrink-0"
                title="Refresh products"
              >
                <RefreshCw
                  className={`w-4 h-4 ${listLoading ? "animate-spin" : ""}`}
                />
              </button>
            </div>
          </div>

          {listLoading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-neutral-400">
              <Loader2 className="w-4 h-4 animate-spin text-yellow-400" />
              <span>Loading products...</span>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="py-10 text-center text-xs text-neutral-500 border border-dashed border-neutral-800 rounded-xl">
              No products found.
            </div>
          ) : (
            <div className="space-y-3 max-h-[680px] overflow-y-auto pr-1">
              {filteredProducts.map((product) => {
                const id = product._id || product.id;
                const currentStock = Math.max(0, Number(product.quantity ?? 0));
                const draftVal = qtyDrafts[id] ?? String(currentStock);
                const parsedDraft = parseStrictNonNegativeInt(draftVal);
                const isDirty =
                  parsedDraft !== null && parsedDraft !== currentStock;
                const isSoldOut = currentStock <= 0;
                const isConfirmingDelete = confirmDeleteId === id;

                return (
                  <div
                    key={id}
                    className="bg-neutral-900 border border-neutral-800 rounded-xl p-3 flex flex-col gap-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={getSafeImageUrl(
                            product.imageUrl || product.image,
                          )}
                          alt={product.title || "Product"}
                          className="w-14 h-14 rounded-lg object-cover bg-neutral-800 shrink-0 border border-neutral-700"
                        />
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-bold text-white truncate">
                            {product.title}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 mt-1">
                            <span className="text-xs font-black text-yellow-400">
                              ₹{product.price}
                            </span>
                            <span className="text-[10px] text-neutral-400 uppercase">
                              {(product.category || "").replace(/-/g, " ")}
                            </span>
                            {isSoldOut ? (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-950 text-rose-400 border border-rose-800">
                                Sold Out
                              </span>
                            ) : currentStock <= 3 ? (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-950 text-amber-300 border border-amber-800">
                                Low: {currentStock}
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-400 border border-emerald-800">
                                Stock: {currentStock}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {!isConfirmingDelete ? (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(id)}
                          disabled={deletingId === id}
                          className="p-2 rounded-lg bg-neutral-950 hover:bg-rose-950/70 border border-neutral-800 hover:border-rose-800 text-rose-400 cursor-pointer shrink-0 transition-colors"
                          title="Delete product"
                          aria-label={`Delete ${product.title}`}
                        >
                          {deletingId === id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Trash2 className="w-4 h-4" />
                          )}
                        </button>
                      ) : (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(product)}
                            disabled={deletingId === id}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            {deletingId === id ? "..." : "Confirm"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            disabled={deletingId === id}
                            className="px-2 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-[11px] font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Quantity controls row */}
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-800/80">
                      <span className="text-[11px] text-neutral-400 font-semibold">
                        Update Qty
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => adjustDraft(id, -1)}
                          className="p-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white cursor-pointer"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={draftVal}
                          onChange={(e) =>
                            setQtyDrafts((prev) => ({
                              ...prev,
                              [id]: e.target.value,
                            }))
                          }
                          className="w-16 px-2 py-1.5 rounded-lg bg-neutral-950 border border-neutral-700 text-white text-center text-xs font-bold focus:outline-none focus:border-yellow-400"
                        />
                        <button
                          type="button"
                          onClick={() => adjustDraft(id, 1)}
                          className="p-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white cursor-pointer"
                          aria-label="Increase quantity"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveQuantity(product)}
                          disabled={savingId === id || !isDirty}
                          className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1 transition-all ${
                            isDirty
                              ? "bg-yellow-400 hover:bg-yellow-300 text-neutral-950 cursor-pointer"
                              : "bg-neutral-800 text-neutral-500 cursor-not-allowed"
                          }`}
                        >
                          {savingId === id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )}
                          <span>Save</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
