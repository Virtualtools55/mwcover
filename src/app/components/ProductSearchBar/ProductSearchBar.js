"use client";

import { useState, useEffect, useRef, Suspense } from "react";
import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { Search, ShoppingBag } from "lucide-react";

function ProductSearchBarContent({
  searchQuery,
  onSearchChange,
  onClearSearch,
  targetRoute = "/",
  placeholder = "Search covers, chargers, earbuds, powerbanks...",
  showCartButton = true,
  cartHref = "/cart",
  floating = true,
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const urlQuery = searchParams.get("search") || "";
  const isControlled = typeof onSearchChange === "function";
  const [localQuery, setLocalQuery] = useState(searchQuery ?? urlQuery);
  const debounceRef = useRef(null);

  useEffect(() => {
    if (isControlled && typeof searchQuery === "string") {
      setLocalQuery(searchQuery);
    }
  }, [isControlled, searchQuery]);

  useEffect(() => {
    if (!isControlled) {
      setLocalQuery(urlQuery);
    }
  }, [isControlled, urlQuery]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const syncUrlQuery = (value) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);

    debounceRef.current = setTimeout(() => {
      const params = new URLSearchParams(searchParams.toString());
      if (value.trim()) {
        params.set("search", value);
      } else {
        params.delete("search");
      }

      const qs = params.toString();
      const dest =
        pathname === targetRoute
          ? qs
            ? `${pathname}?${qs}`
            : pathname
          : qs
          ? `${targetRoute}?${qs}`
          : targetRoute;

      router.replace(dest, { scroll: false });
    }, 150);
  };

  const currentValue = isControlled ? (searchQuery ?? "") : localQuery;

  const handleChange = (e) => {
    const nextVal = e.target.value;
    setLocalQuery(nextVal);

    if (isControlled) {
      onSearchChange(nextVal);
    }
    syncUrlQuery(nextVal);
  };

  const handleClear = () => {
    setLocalQuery("");
    if (typeof onClearSearch === "function") {
      onClearSearch();
    } else if (isControlled) {
      onSearchChange("");
    }
    syncUrlQuery("");
  };

  return (
    <div
      className={
        floating
          ? "sticky top-[76px] sm:top-[82px] md:top-[93px] z-30 px-4 sm:px-6 pt-2 pb-2 bg-[#FAF9F5]/95 backdrop-blur-md"
          : "w-full"
      }
    >
      <div className="w-full max-w-2xl mx-auto flex items-center gap-2.5 bg-white border border-neutral-200/90 rounded-2xl sm:rounded-3xl p-1.5 sm:p-2 shadow-lg shadow-neutral-900/10">
        <div className="relative flex-1 flex items-center bg-neutral-50 focus-within:bg-white border border-transparent focus-within:border-amber-400 focus-within:ring-4 focus-within:ring-amber-400/20 rounded-xl sm:rounded-2xl px-3.5 py-2 transition-all duration-200">
          <Search className="w-4 h-4 sm:w-5 sm:h-5 text-amber-500 mr-2.5 shrink-0" />
          <input
            type="text"
            placeholder={placeholder}
            value={currentValue}
            onChange={handleChange}
            className="w-full bg-transparent text-xs sm:text-sm font-semibold text-neutral-900 placeholder:text-neutral-400 focus:outline-none"
          />
          {currentValue && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear search"
              className="text-xs text-neutral-500 hover:text-neutral-800 bg-neutral-200 hover:bg-neutral-300 rounded-full px-2 py-0.5 ml-1.5 font-bold transition-colors cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>

        {showCartButton && (
          <Link
            href={cartHref}
            className="p-2.5 bg-amber-400 hover:bg-amber-300 border border-amber-500/50 rounded-xl sm:rounded-2xl text-neutral-950 transition-all flex items-center justify-center shrink-0 shadow-sm active:scale-95 cursor-pointer"
            title="View Cart"
          >
            <ShoppingBag className="w-5 h-5" />
          </Link>
        )}
      </div>
    </div>
  );
}

function SearchBarFallback({ floating, placeholder, showCartButton, cartHref }) {
  return (
    <div
      className={
        floating
          ? "sticky top-[76px] sm:top-[82px] md:top-[93px] z-30 px-4 sm:px-6 pt-2 pb-2 bg-[#FAF9F5]/95 backdrop-blur-md"
          : "w-full"
      }
    >
      <div className="w-full max-w-2xl mx-auto flex items-center gap-2.5 bg-white border border-neutral-200/90 rounded-2xl sm:rounded-3xl p-1.5 sm:p-2 shadow-lg shadow-neutral-900/10">
        <div className="relative flex-1 flex items-center bg-neutral-50 rounded-xl sm:rounded-2xl px-3.5 py-2">
          <Search className="w-4 h-4 sm:w-5 sm:h-5 text-amber-500 mr-2.5 shrink-0" />
          <input
            type="text"
            disabled
            placeholder={placeholder}
            className="w-full bg-transparent text-xs sm:text-sm font-semibold text-neutral-900 placeholder:text-neutral-400 focus:outline-none"
          />
        </div>
        {showCartButton && (
          <Link
            href={cartHref}
            className="p-2.5 bg-amber-400 rounded-xl sm:rounded-2xl text-neutral-950 flex items-center justify-center shrink-0"
            title="View Cart"
          >
            <ShoppingBag className="w-5 h-5" />
          </Link>
        )}
      </div>
    </div>
  );
}

export default function ProductSearchBar(props) {
  return (
    <Suspense
      fallback={
        <SearchBarFallback
          floating={props.floating ?? true}
          placeholder={props.placeholder ?? "Search covers, chargers, earbuds, powerbanks..."}
          showCartButton={props.showCartButton ?? true}
          cartHref={props.cartHref ?? "/cart"}
        />
      }
    >
      <ProductSearchBarContent {...props} />
    </Suspense>
  );
}