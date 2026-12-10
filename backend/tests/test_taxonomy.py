import unittest

from services.taxonomy import clean_vernacular_names


def rec(name, lang=None, preferred=False):
    return {"vernacularName": name, "language": lang, "preferred": preferred}


class CleanVernacularNamesTest(unittest.TestCase):
    def test_most_reported_english_name_wins(self):
        common, _ = clean_vernacular_names(
            [rec("Indian saffron", "eng"), rec("turmeric", "eng"), rec("Turmeric", "eng"), rec("Curcuma", "fra")],
            ["Curcuma longa"],
        )
        self.assertEqual(common, "Turmeric")

    def test_preferred_flag_beats_frequency(self):
        common, _ = clean_vernacular_names(
            [rec("Bitter leaf", "eng"), rec("Bitter leaf", "eng"), rec("African bitter leaf", "eng", preferred=True)],
            ["Vernonia amygdalina"],
        )
        self.assertEqual(common, "African bitter leaf")

    def test_deduplicates_case_within_a_language(self):
        _, names = clean_vernacular_names(
            [rec("ewuro", "yor"), rec("Ewuro", "yor"), rec("Ewuro", "eng")], ["Vernonia amygdalina"]
        )
        self.assertEqual([(n.name, n.language) for n in names], [("Ewuro", "eng"), ("Ewuro", "yor")])

    def test_drops_scientific_names_and_broken_text(self):
        _, names = clean_vernacular_names(
            [rec("Curcuma longa", "eng"), rec("�bad", "zho"), rec("  ", "eng"), rec("haldi", "hin")],
            ["Curcuma longa"],
        )
        self.assertEqual([n.name for n in names], ["Haldi"])

    def test_keeps_non_latin_scripts_as_written(self):
        _, names = clean_vernacular_names([rec("हलदी", "hin")], ["Curcuma longa"])
        self.assertEqual(names[0].name, "हलदी")

    def test_spacing_and_hyphen_variants_merge(self):
        _, names = clean_vernacular_names(
            [rec("River Bitter-tea", "eng"), rec("River Bittertea", "eng")], ["Vernonia amygdalina"]
        )
        self.assertEqual(len(names), 1)

    def test_no_english_name(self):
        common, names = clean_vernacular_names([rec("onugbu", "ibo")], ["Vernonia amygdalina"])
        self.assertIsNone(common)
        self.assertEqual(names[0].language, "ibo")


if __name__ == "__main__":
    unittest.main()
