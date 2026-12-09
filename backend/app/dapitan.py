DAPITAN_CITY = "Dapitan City"
ALL_DAPITAN_BARANGAYS = "All barangays in Dapitan City"

DAPITAN_BARANGAYS = (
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
)

HOUSE_RULES = (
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
)


def is_dapitan_barangay(value: str) -> bool:
    return value in DAPITAN_BARANGAYS


def matches_area(preferred_area: str, property_area: str) -> bool:
    preferred = preferred_area.strip().casefold()
    listed = property_area.strip().casefold()
    if preferred == ALL_DAPITAN_BARANGAYS.casefold():
        return listed in {area.casefold() for area in DAPITAN_BARANGAYS}
    return listed == preferred


def make_dapitan_address(area: str, specific_location: str = "") -> str:
    parts = [specific_location.strip(), area.strip(), DAPITAN_CITY]
    return ", ".join(part for part in parts if part)
