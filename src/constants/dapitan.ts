export const DAPITAN_CITY = "Dapitan City";
export const ALL_DAPITAN_BARANGAYS = "All barangays in Dapitan City";

export const DAPITAN_BARANGAYS = [
  "Aliguay",
  "Antipolo",
  "Aseniero",
  "Ba-ao",
  "Bagting",
  "Banbanan",
  "Banonong",
  "Barcelona",
  "Baylimango",
  "Burgos",
  "Canlucani",
  "Carang",
  "Cawa-cawa",
  "Dampalan",
  "Daro",
  "Dawo",
  "Diwa-an",
  "Guimputlan",
  "Hilltop",
  "Ilaya",
  "Kauswagan",
  "Larayan",
  "Linabo",
  "Liyang",
  "Maria Cristina",
  "Maria Uray",
  "Masidlakon",
  "Napo",
  "Opao",
  "Oro",
  "Owaon",
  "Oyan",
  "Polo",
  "Potol",
  "Potungan",
  "San Francisco",
  "San Nicolas",
  "San Pedro",
  "San Vicente",
  "Santa Cruz",
  "Santo Niño",
  "Selinog",
  "Sicayab-Bucana",
  "Sigayan",
  "Sinonoc",
  "Sulangon",
  "Tag-ulo",
  "Taguilon",
  "Talisay (Matagobtob Pob.)",
  "Tamion",
] as const;

export const HOUSE_RULES = [
  "No smoking indoors",
  "No pets allowed",
  "No overnight guests",
  "No alcoholic beverages",
  "No excessive noise or loud music",
  "No cooking inside bedrooms",
  "No harassment or disruptive behavior",
  "No illegal drugs or substances",
  "No gambling",
  "No unauthorized visitors",
  "No parties or large gatherings",
  "Maintain cleanliness in shared areas",
  "Dispose of garbage properly",
  "Respect other tenants' privacy",
  "No unauthorized room modifications",
  "Turn off appliances when not in use",
] as const;

export function isDapitanBarangay(value: string): boolean {
  return (DAPITAN_BARANGAYS as readonly string[]).includes(value);
}

export function createDapitanAddress(
  area: string,
  specificLocation: string,
): string {
  const parts = [specificLocation.trim(), area.trim(), DAPITAN_CITY].filter(
    Boolean,
  );
  return parts.join(", ");
}
