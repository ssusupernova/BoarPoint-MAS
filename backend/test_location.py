import unittest

from app.dapitan import (
    ALL_DAPITAN_BARANGAYS,
    DAPITAN_BARANGAYS,
    HOUSE_RULES,
    make_dapitan_address,
    matches_area,
)


class DapitanLocationTests(unittest.TestCase):
    def test_address_uses_optional_location_barangay_and_fixed_city(self):
        self.assertEqual(
            make_dapitan_address("Potol", "Tambak Street"),
            "Tambak Street, Potol, Dapitan City",
        )
        self.assertEqual(
            make_dapitan_address("Potol"),
            "Potol, Dapitan City",
        )

    def test_barangays_are_unique_and_alphabetized(self):
        self.assertEqual(len(DAPITAN_BARANGAYS), 50)
        self.assertEqual(len(set(DAPITAN_BARANGAYS)), 50)
        self.assertEqual(
            list(DAPITAN_BARANGAYS),
            sorted(DAPITAN_BARANGAYS, key=str.casefold),
        )

    def test_specific_and_all_barangay_filters_are_constrained(self):
        self.assertTrue(matches_area("Potol", "Potol"))
        self.assertFalse(matches_area("Potol", "Dapitan City"))
        self.assertTrue(matches_area(ALL_DAPITAN_BARANGAYS, "Potol"))
        self.assertFalse(matches_area(ALL_DAPITAN_BARANGAYS, "Dapitan City"))
        self.assertFalse(matches_area(ALL_DAPITAN_BARANGAYS, "Dipolog City"))

    def test_house_rules_are_optional_without_default_restrictions(self):
        self.assertEqual(len(HOUSE_RULES), 16)


if __name__ == "__main__":
    unittest.main()
