export const SERVICEABLE_VILLAGES = [
  {
    slug: "rampur",
    name: "Rampur",
    pincodes: ["482001"],
    note: "Home delivery available",
  },
  {
    slug: "bhedaghat-road",
    name: "Bhedaghat Road",
    pincodes: ["482003"],
    note: "Home delivery available",
  },
  {
    slug: "tilwara",
    name: "Tilwara",
    pincodes: ["482003"],
    note: "Selected lanes only",
  },
];

export function checkVillageServiceability({ villageSlug = "", pincode = "" }) {
  const cleanSlug = String(villageSlug).trim().toLowerCase();
  const cleanPin = String(pincode).replace(/\D/g, "").slice(0, 6);

  const matchedVillage = SERVICEABLE_VILLAGES.find(
    (v) => v.slug === cleanSlug
  );

  if (matchedVillage) {
    const pinMatches =
      !cleanPin || matchedVillage.pincodes.includes(cleanPin);
    if (pinMatches) {
      return {
        serviceable: true,
        village: matchedVillage,
        pincode: cleanPin || matchedVillage.pincodes[0],
        message: `Delivery is available in ${matchedVillage.name}.`,
      };
    }
    return {
      serviceable: false,
      village: matchedVillage,
      pincode: cleanPin,
      message: `PIN ${cleanPin} does not match ${matchedVillage.name}. Please check your village PIN code.`,
    };
  }

  if (cleanPin.length === 6) {
    const pinMatches = SERVICEABLE_VILLAGES.filter((v) =>
      v.pincodes.includes(cleanPin)
    );
    if (pinMatches.length > 0) {
      return {
        serviceable: true,
        village: null,
        candidates: pinMatches,
        pincode: cleanPin,
        message: `Delivery is available for PIN ${cleanPin}. Please pick your exact village.`,
      };
    }
  }

  return {
    serviceable: false,
    village: null,
    pincode: cleanPin,
    message:
      "Sorry, delivery is not available in your village yet. Please select a supported village or join the waitlist.",
  };
}