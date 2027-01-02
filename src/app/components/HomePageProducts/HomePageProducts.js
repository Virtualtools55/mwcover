"use client";

import { useState, useEffect, useRef, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  PackageOpen,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  MoveRight,
  CheckCircle2,
} from "lucide-react";

const CATEGORY_SECTIONS = [
  {
    mainTitle: "Mobile Covers",
    categories: [{ label: "Mobile Covers", value: "mobile-cover" }],
  },
  {
    mainTitle: "Charging & Cables",
    categories: [
      { label: "Micro Cable", value: "micro-cable" },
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
    mainTitle: "Audio & Sound",
    categories: [
      { label: "TWS Earbuds", value: "tws-earbuds" },
      { label: "Neckband", value: "neckband" },
      { label: "Wired Earphones", value: "wired-earphones" },
      { label: "Bluetooth Headphones", value: "bluetooth-headphones" },
      { label: "Portable Speaker", value: "portable-speaker" },
      { label: "AUX Cable", value: "aux-cable" },
    ],
  },
  {
    mainTitle: "Power Bank & Battery",
    categories: [
      { label: "Power Bank", value: "power-bank" },
      { label: "Battery", value: "battery" },
      { label: "Battery Charger", value: "battery-charger" },
      { label: "Wireless Power Bank", value: "wireless-power-bank" },
    ],
  },
  {
    mainTitle: "Stands & Holders",
    categories: [
      { label: "Desk Mobile Stand", value: "desk-mobile-stand" },
      { label: "Car Mobile Holder", value: "car-mobile-holder" },
      { label: "Bike Mobile Holder", value: "bike-mobile-holder" },
      { label: "Magnetic Holder", value: "magnetic-holder" },
      { label: "Flexible Mobile Stand", value: "flexible-mobile-stand" },
    ],
  },
  {
    mainTitle: "Adapters & Converters",
    categories: [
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
    mainTitle: "Smart Gadgets",
    categories: [
      { label: "Smartwatch", value: "smartwatch" },
      { label: "Fitness Band", value: "fitness-band" },
      { label: "Smart Tag", value: "smart-tag" },
      { label: "Bluetooth Tracker", value: "bluetooth-tracker" },
      { label: "Smart LED Gadgets", value: "smart-led-gadgets" },
    ],
  },
  {
    mainTitle: "Vlogging & Photography",
    categories: [
      { label: "Selfie Stick", value: "selfie-stick" },
      { label: "Tripod", value: "tripod" },
      { label: "Ring Light", value: "ring-light" },
      { label: "Mobile Lens", value: "mobile-lens" },
      { label: "Phone Camera Accessories", value: "phone-camera-accessories" },
    ],
  },
  {
    mainTitle: "Mobile Gaming",
    categories: [
      { label: "Mobile Gaming Controller", value: "mobile-gaming-controller" },
      { label: "Gaming Trigger", value: "gaming-trigger" },
      { label: "Gaming Finger Sleeve", value: "gaming-finger-sleeve" },
      { label: "Mobile Cooling Fan", value: "mobile-cooling-fan" },
      { label: "Gaming Headphones", value: "gaming-headphones" },
    ],
  },
  {
    mainTitle: "Phones",
    categories: [{ label: "Keypad Phones", value: "keypad-phones" }],
  },
];

function ProductSkeleton() {
  return (
    <div className="bg-white border border-neutral-200/70 rounded-2xl overflow-hidden p-3 space-y-3 shadow-xs">
      <div className="relative aspect-square w-full bg-neutral-200/60 rounded-xl overflow-hidden">
        <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.6s_infinite] bg-gradient-to-r from-transparent via-white/40 to-transparent" />
      </div>
      <div className="space-y-2">
        <div className="h-3.5 bg-neutral-200/80 rounded-md w-3/4 animate-pulse" />
        <div className="flex items-center gap-2">
          <div className="h-4 bg-neutral-300 rounded-md w-1/3 animate-pulse" />
          <div className="h-3 bg-neutral-200 rounded-md w-1/4 animate-pulse" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-1.5 pt-1">
        <div className="h-8 bg-neutral-200/70 rounded-xl animate-pulse" />
        <div className="h-8 bg-amber-200/60 rounded-xl animate-pulse" />
      </div>
    </div>
  );
}

function HomePageProductsInner() {
  const searchParams = useSearchParams();
  const categoryParam = searchParams.get("category");
  const initialSearchParam = searchParams.get("search") || "";

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState(initialSearchParam);
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [toast, setToast] = useState({ show: false, message: "" });

  const scrollContainerRef = useRef(null);

  useEffect(() => {
    fetchProducts();
  }, []);

  useEffect(() => {
    if (categoryParam) setSelectedCategory(categoryParam);
  }, [categoryParam]);

  useEffect(() => {
    setSearchQuery(searchParams.get("search") || "");
  }, [searchParams]);

  const fetchProducts = async () => {
    try {
      setLoading(true);
      let res = await fetch("/api/products", { cache: "no-store" });
      if (!res.ok)
        res = await fetch("/api/admin/fetchProducts", { cache: "no-store" });
      const data = await res.json();

      if (data.success && Array.isArray(data.data)) setProducts(data.data);
      else if (Array.isArray(data.products)) setProducts(data.products);
      else if (Array.isArray(data)) setProducts(data);
      else setProducts([]);
    } catch (error) {
      console.error("Error fetching products:", error);
      setProducts([]);
    } finally {
      setLoading(false);
    }
  };

  const showToast = (message) => {
    setToast({ show: true, message });
    setTimeout(() => setToast({ show: false, message: "" }), 2500);
  };

  const scrollSlider = (direction) => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollBy({
        left: direction === "left" ? -240 : 240,
        behavior: "smooth",
      });
    }
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredProducts = products.filter((product) => {
    const matchesSearch =
      !normalizedQuery ||
      (product.title &&
        product.title.toLowerCase().includes(normalizedQuery)) ||
      (product.description &&
        product.description.toLowerCase().includes(normalizedQuery)) ||
      (product.category &&
        product.category.toLowerCase().includes(normalizedQuery));
    const matchesCategory =
      selectedCategory === "all" || product.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  return (
    <div className="min-h-screen bg-[#FAF9F5] text-neutral-900 flex flex-col font-sans selection:bg-amber-400 selection:text-black relative">
      <div className="bg-amber-400 text-neutral-950 text-[11px] sm:text-xs font-extrabold py-2 px-3 text-center tracking-wide shadow-xs">
        ⚡ Minimum Order Quantity is 2 Items | Fast Shipping Only Within 15 km
        of Main Hub 🚀
      </div>

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6 sm:space-y-10">
        <div className="space-y-2 bg-white p-3 rounded-2xl border border-neutral-200 shadow-sm">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-1.5 text-xs font-black text-neutral-900 uppercase tracking-wider">
              <SlidersHorizontal className="w-3.5 h-3.5 text-amber-500" />
              <span>Explore Categories</span>
            </div>
            <div className="flex items-center gap-1 text-[11px] font-bold text-amber-800 bg-amber-400/15 px-2.5 py-0.5 rounded-full border border-amber-400/30">
              <span>Swipe</span>
              <MoveRight className="w-3 h-3" />
            </div>
          </div>

          <div className="relative flex items-center gap-1">
            <button
              type="button"
              onClick={() => scrollSlider("left")}
              className="z-10 p-2 rounded-xl bg-neutral-100 hover:bg-neutral-200 active:scale-95 text-neutral-800 transition-all cursor-pointer border border-neutral-200 shrink-0"
              aria-label="Scroll Left"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div
              ref={scrollContainerRef}
              className="flex items-center gap-2 overflow-x-auto py-1 px-1 scrollbar-none scroll-smooth w-full touch-pan-x"
              style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
            >
              <button
                type="button"
                onClick={() => setSelectedCategory("all")}
                className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer shrink-0 touch-manipulation ${
                  selectedCategory === "all"
                    ? "bg-amber-400 text-neutral-950 shadow-md ring-2 ring-amber-400/50"
                    : "bg-neutral-50 text-neutral-700 hover:text-black border border-neutral-200"
                }`}
              >
                All Products
              </button>

              {CATEGORY_SECTIONS.flatMap((s) => s.categories).map((cat) => (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => setSelectedCategory(cat.value)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer shrink-0 touch-manipulation ${
                    selectedCategory === cat.value
                      ? "bg-amber-400 text-neutral-950 font-bold shadow-md ring-2 ring-amber-400/50"
                      : "bg-neutral-50 text-neutral-700 hover:text-black border border-neutral-200"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => scrollSlider("right")}
              className="z-10 p-2 rounded-xl bg-neutral-100 hover:bg-neutral-200 active:scale-95 text-neutral-800 transition-all cursor-pointer border border-neutral-200 shrink-0"
              aria-label="Scroll Right"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {normalizedQuery && (
          <div className="flex items-center justify-between bg-white px-4 py-2.5 rounded-2xl border border-neutral-200 text-xs">
            <p className="font-semibold text-neutral-600">
              Showing results for{" "}
              <span className="font-black text-neutral-950">
                &ldquo;{searchQuery.trim()}&rdquo;
              </span>{" "}
              ({filteredProducts.length})
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="text-amber-700 hover:text-amber-900 font-extrabold cursor-pointer"
            >
              Reset Search
            </button>
          </div>
        )}

        {loading ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-200/80 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500"></span>
                </span>
                <span className="text-xs font-black text-neutral-800 uppercase tracking-wider">
                  Fetching Latest Arrivals...
                </span>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-5">
              {Array.from({ length: 10 }).map((_, index) => (
                <ProductSkeleton key={index} />
              ))}
            </div>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="text-center py-16 border border-dashed border-neutral-300 bg-white rounded-3xl space-y-3 px-4 shadow-sm">
            <PackageOpen className="w-10 h-10 text-neutral-400 mx-auto" />
            <p className="text-neutral-800 text-sm font-bold">
              No products found in this section.
            </p>
            <p className="text-neutral-400 text-xs">
              Try selecting &apos;All Products&apos; or search for another
              keyword.
            </p>
          </div>
        ) : selectedCategory !== "all" || normalizedQuery !== "" ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-5">
            {filteredProducts.map((product) => (
              <ProductCard
                key={product._id || product.id}
                product={product}
                onAddToCartSuccess={showToast}
              />
            ))}
          </div>
        ) : (
          <div className="space-y-8 sm:space-y-12">
            {CATEGORY_SECTIONS.map((section, idx) => {
              const sectionCategoryValues = section.categories.map(
                (c) => c.value,
              );
              const sectionProducts = products.filter((p) =>
                sectionCategoryValues.includes(p.category),
              );
              if (sectionProducts.length === 0) return null;

              return (
                <div key={idx} className="space-y-4">
                  <div className="flex items-center justify-between border-b border-neutral-200 pb-2">
                    <h2 className="text-sm sm:text-base font-black text-neutral-900 flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-400"></span>
                      {section.mainTitle}
                    </h2>
                    <span className="text-xs text-neutral-500 font-semibold">
                      {sectionProducts.length} items
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-5">
                    {sectionProducts.map((product) => (
                      <ProductCard
                        key={product._id || product.id}
                        product={product}
                        onAddToCartSuccess={showToast}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      <div
        className={`fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 transition-all duration-300 transform ${
          toast.show
            ? "opacity-100 scale-100 pointer-events-auto"
            : "opacity-0 scale-90 pointer-events-none"
        }`}
      >
        <div className="bg-neutral-900 text-white px-6 py-4 rounded-3xl shadow-2xl border border-neutral-800 flex items-center gap-3.5 max-w-sm w-[90vw]">
          <div className="w-8 h-8 rounded-xl bg-amber-400 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5 text-neutral-950 stroke-[2.5]" />
          </div>
          <span className="text-xs sm:text-sm font-semibold tracking-wide text-neutral-100 line-clamp-2">
            {toast.message}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function HomePageProducts() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF9F5] flex items-center justify-center">
          <div className="flex items-center gap-2 text-xs font-black uppercase text-neutral-500 tracking-wider">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping"></span>
            Initializing Store...
          </div>
        </div>
      }
    >
      <HomePageProductsInner />
    </Suspense>
  );
}

function ProductCard({ product, onAddToCartSuccess }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);

  const origPrice = Number(product.originalPrice) || 0;
  const sellPrice = Number(product.price) || 0;
  const discountPercent =
    origPrice > sellPrice
      ? Math.round(((origPrice - sellPrice) / origPrice) * 100)
      : 0;

  // Backend/quantity availability check (numeric count is intentionally hidden in UI)
  const quantity = Number(product.quantity ?? 0);
  const isAvailable = Number.isFinite(quantity) && quantity > 0;
  const isSoldOut = !isAvailable;
  const productId = product._id || product.id;

  const handleCardClick = () => {
    router.push(`/product/${productId}`);
  };

  const handleAddToCart = async (e) => {
    e.stopPropagation();
    e.preventDefault();
    if (isSoldOut) {
      onAddToCartSuccess(`${product.title} is Sold Out.`);
      return;
    }

    setAdding(true);
    try {
      const res = await fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId,
          title: product.title,
          price: sellPrice,
          imageUrl: product.imageUrl || product.image,
          quantity: 1,
        }),
      });

      if (res.status === 401) {
        window.location.href = "/auth/signin";
        return;
      }

      const json = await res.json();
      if (json.success) {
        onAddToCartSuccess(`${product.title} ✨ Added to bag successfully!`);
      } else {
        onAddToCartSuccess(json.error || "Failed to add product.");
      }
    } catch (error) {
      console.error("Error adding to cart:", error);
      onAddToCartSuccess("Something went wrong. Try again.");
    } finally {
      setAdding(false);
    }
  };

  return (
    <div
      onClick={handleCardClick}
      className="bg-white border border-neutral-200/60 rounded-2xl overflow-hidden hover:border-amber-400 transition-all duration-200 group flex flex-col justify-between shadow-xs hover:shadow-lg w-full cursor-pointer"
    >
      <div>
        <div className="relative aspect-square overflow-hidden bg-neutral-100">
          <img
            src={product.imageUrl || product.image || "/placeholder.png"}
            alt={product.title || "Product"}
            className={`w-full h-full object-cover transition-transform duration-300 ${
              isSoldOut ? "opacity-60 grayscale" : "group-hover:scale-105"
            }`}
            onError={(e) => {
              e.target.src =
                "https://images.unsplash.com/photo-1580910051074-3eb694886505?w=500&auto=format&fit=crop&q=60";
            }}
          />

          {product.category && (
            <span className="absolute top-2 left-2 bg-white/95 backdrop-blur-md text-[9px] text-neutral-700 px-2 py-0.5 rounded-full uppercase tracking-wider font-bold border border-neutral-200 shadow-xs max-w-[75%] truncate">
              {product.category.replace(/-/g, " ")}
            </span>
          )}

          {isSoldOut ? (
            <span className="absolute top-2 right-2 bg-rose-600 text-white text-[9px] font-black px-2.5 py-0.5 rounded-full shadow-sm uppercase tracking-wider">
              Sold Out
            </span>
          ) : discountPercent > 0 ? (
            <span className="absolute top-2 right-2 bg-amber-400 text-neutral-950 text-[9px] font-black px-2 py-0.5 rounded-full shadow-sm">
              {discountPercent}% OFF
            </span>
          ) : null}
        </div>

        <div className="p-3 space-y-1.5">
          <h3 className="text-xs sm:text-sm font-bold text-black group-hover:text-amber-500 transition-colors line-clamp-1">
            {product.title}
          </h3>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs sm:text-sm font-black text-neutral-900">
                ₹{sellPrice}
              </span>
              {origPrice > sellPrice && (
                <span className="text-[11px] sm:text-xs text-rose-600 line-through font-mono">
                  ₹{origPrice}
                </span>
              )}
            </div>

            <span
              className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border ${
                isSoldOut
                  ? "bg-rose-50 text-rose-600 border-rose-200"
                  : "bg-emerald-50 text-emerald-700 border-emerald-200"
              }`}
            >
              {isSoldOut ? "Sold Out" : "Available"}
            </span>
          </div>
        </div>
      </div>

      <div
        className="p-3 pt-0 grid grid-cols-2 gap-1.5"
        onClick={(e) => e.stopPropagation()}
      >
        <Link
          href={`/product/${productId}`}
          className="w-full block text-center bg-neutral-100 hover:bg-neutral-200 text-neutral-800 font-bold py-2 rounded-xl text-[11px] transition-all border border-neutral-200 cursor-pointer"
        >
          Details
        </Link>
        <button
          type="button"
          onClick={handleAddToCart}
          disabled={adding || isSoldOut}
          className={`w-full font-extrabold py-2 rounded-xl text-[11px] transition-all shadow-sm ${
            isSoldOut
              ? "bg-neutral-200 text-neutral-500 cursor-not-allowed"
              : "bg-amber-400 hover:bg-amber-300 text-neutral-950 cursor-pointer active:scale-95 disabled:opacity-50"
          }`}
        >
          {isSoldOut ? "Sold Out" : adding ? "Adding..." : "Add Bag"}
        </button>
      </div>
    </div>
  );
}