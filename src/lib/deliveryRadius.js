export const DELIVERY_HUB = {
  name: "Main Village Hub",
  lat: 21.6618489, // Apne village/hub ka latitude daalo
  lng: 79.5480926, // Apne village/hub ka longitude daalo
  radiusKm: 15,
};

const EARTH_RADIUS_KM = 6371;

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

export function calculateDistanceKm(lat1, lng1, lat2, lng2) {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

export function checkRadiusServiceability(lat, lng) {
  const numLat = Number(lat);
  const numLng = Number(lng);

  if (
    !Number.isFinite(numLat) ||
    !Number.isFinite(numLng) ||
    numLat < -90 ||
    numLat > 90 ||
    numLng < -180 ||
    numLng > 180
  ) {
    return {
      serviceable: false,
      distanceKm: null,
      radiusKm: DELIVERY_HUB.radiusKm,
      message: "Please share your location so we can check 15 km delivery.",
    };
  }

  const distanceKm = Number(
    calculateDistanceKm(
      DELIVERY_HUB.lat,
      DELIVERY_HUB.lng,
      numLat,
      numLng
    ).toFixed(2)
  );

  const serviceable = distanceKm <= DELIVERY_HUB.radiusKm;

  return {
    serviceable,
    distanceKm,
    radiusKm: DELIVERY_HUB.radiusKm,
    hubName: DELIVERY_HUB.name,
    message: serviceable
      ? `Delivery available (${distanceKm} km from ${DELIVERY_HUB.name}, within 15 km).`
      : `Sorry, delivery is only for villages within 15 km of our main point. Your spot is ${distanceKm} km away.`,
  };
}