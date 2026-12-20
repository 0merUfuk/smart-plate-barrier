import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

from backend.plate_routing import classify_plate, normalize_non_tr_plate
from backend.store import Conflict, Store


class PlateRoutingTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.store = Store(Path(self.tmp.name) / "test.sqlite3")

    def record(self, text, request, confidence=.99, status="ok", image="sha"):
        obs = SimpleNamespace(raw_text=text, normalized_text=text, status=status,
                              confidence=confidence, error=None)
        return self.store.record_device_observation("dev", "session", request, image, obs)

    def test_format_classification(self):
        self.assertEqual(classify_plate("34 ABC 123"), "TR")
        self.assertEqual(classify_plate("AB-123-CD"), "NON_TR")
        self.assertEqual(classify_plate(""), "UNKNOWN")
        self.assertEqual(classify_plate("invalid!"), "UNKNOWN")

    def test_standard_tr_group_lengths(self):
        for plate in ["34 A 1234", "34 A 12345", "34 AB 123", "34 AB 1234",
                      "34 ABC 12", "34 ABC 123"]:
            with self.subTest(plate=plate):
                self.assertEqual(classify_plate(plate), "TR")
        for plate in ["34 A 123", "34 AB 12345", "34 ABC 1234", "00 ABC 123"]:
            with self.subTest(plate=plate):
                self.assertEqual(classify_plate(plate), "NON_TR")
                with self.assertRaises(ValueError):
                    self.store.change_plate(plate, plate_type="TR")

    def test_invalid_province_demo(self):
        self.assertEqual(classify_plate("81 ABC 123"), "TR")
        self.assertEqual(classify_plate("82 ABC 123"), "NON_TR")
        self.assertEqual(self.record("82ABC123", "before-82")["decision"], "deny")
        self.store.change_plate("82 ABC 123", plate_type="NON_TR")
        result = self.record("82ABC123", "allowed-82")
        self.assertEqual(result["plate_classification"]["plate_type"], "NON_TR")
        self.assertEqual(result["decision"], "allow")

    def test_foreign_list_lifecycle(self):
        self.assertEqual(self.record("AB123CD", "before")["decision"], "deny")
        self.store.change_plate("AB-123-CD", plate_type="NON_TR")
        result = self.record("AB123CD", "allowed")
        self.assertEqual(result["plate_classification"]["plate_type"], "NON_TR")
        self.assertEqual(result["decision"], "allow")
        self.store.change_plate("AB123CD", add=False, plate_type="NON_TR")
        self.assertEqual(self.record("AB123CD", "after")["decision"], "deny")

    def test_tr_and_low_confidence(self):
        self.assertEqual(self.record("34DMO01", "tr")["decision"], "allow")
        self.assertEqual(self.record("34DMO01", "low", .5)["decision"], "unreadable")
        self.assertEqual(self.record("AB123CD", "err", status="error")["decision"], "error")

    def test_duplicate(self):
        self.record("34DMO01", "r")
        self.assertTrue(self.record("34DMO01", "r")["duplicate"])
        with self.assertRaises(Conflict):
            self.record("34DMO01", "r", image="other")

    def test_invalid_foreign(self):
        for value in ["", "ABC", "123", "Ж123", "A@123"]:
            with self.subTest(value=value), self.assertRaises(ValueError):
                normalize_non_tr_plate(value)

    def test_snapshot(self):
        self.store.change_plate("AB123CD", plate_type="NON_TR")
        self.record("AB123CD", "r")
        snapshot = self.store.routing_snapshot()
        self.assertEqual(snapshot["non_tr_allowed_plates"], ["AB123CD"])
        self.assertEqual(snapshot["observations"][0]["decision"], "allow")
