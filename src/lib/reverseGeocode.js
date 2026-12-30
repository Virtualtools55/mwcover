export async function reverseGeocodeCoords(lat, lng) {
  const numLat = Number(lat);
  const numLng = Number(lng);
  const fallback = {
    address: `GPS Pin (${numLat.toFixed(5)}, ${numLng.toFixed(5)})`,
    pincode: "",
  };

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      numLat
    )}&lon=${encodeURIComponent(numLng)}`;

    const res = await fetch(url, {
      headers: {
        "User-Agent": "CaseoDeliveryApp/1.0 (support@caseo.in)",
        "Accept-Language": "en",
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) return fallback;

    const data = await res.json();
    const postcode = String(data?.address?.postcode || "")
      .replace(/\D/g, "")
      .slice(0, 6);

    const parts = [
      data?.address?.road || data?.address?.neighbourhood || data?.address?.village,
      data?.address?.suburb || data?.address?.town || data?.address?.city,
      data?.address?.state_district,
      data?.address?.state,
    ].filter(Boolean);

    const formattedAddress =
      parts.length > 0
        ? parts.join(", ")
        : data?.display_name || fallback.address;

    return {
      address: formattedAddress,
      pincode: postcode,
    };
  } catch {
    return fallback;
  }
}