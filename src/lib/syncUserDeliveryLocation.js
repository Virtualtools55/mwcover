import User from "@/models/User";
import { checkRadiusServiceability } from "@/lib/deliveryRadius";
import { reverseGeocodeCoords } from "@/lib/reverseGeocode";

export async function syncUserDeliveryLocation(userId, deliveryLocation) {
  if (!userId || !deliveryLocation) return null;

  const { lat, lng } = deliveryLocation;
  const check = checkRadiusServiceability(lat, lng);
  if (!check.serviceable) return null;

  const geo = await reverseGeocodeCoords(lat, lng);

  const updateFields = {
    address: geo.address,
    deliveryLocation: {
      lat: Number(lat),
      lng: Number(lng),
      distanceKm: check.distanceKm,
      updatedAt: new Date(),
    },
  };

  if (geo.pincode) {
    updateFields.pincode = geo.pincode;
  }

  return User.findByIdAndUpdate(
    userId,
    { $set: updateFields },
    { new: true, lean: true }
  );
}