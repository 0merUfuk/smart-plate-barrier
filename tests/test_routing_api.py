import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

try:
    import cv2
    import fast_plate_ocr
    from fastapi.testclient import TestClient
    from backend.fastapi_app import create_app, DEVICE_AUTH_TOKEN
    AVAILABLE = True
except ImportError:
    AVAILABLE = False


@unittest.skipUnless(AVAILABLE, "FastAPI and OCR dependencies required")
class RoutingAPITests(unittest.TestCase):
    def test_local_operator_and_device_contract(self):
        class OCR:
            def recognize(self, image, roi=None):
                return SimpleNamespace(
                    raw_text="AB123CD", normalized_text="AB123CD", confidence=.99,
                    status="ok", country_hint="France", country_prob=.99, error=None,
                    engine="fake", model_name="fake", latency_ms=1, plate_localized=True,
                )
        with tempfile.TemporaryDirectory() as tmp:
            app = create_app(str(Path(tmp) / "test.sqlite3"), OCR())
            with TestClient(app, client=("127.0.0.1", 1234)) as client:
                response = client.post("/api/plates/add", json={"plate": "AB-123-CD", "plate_type": "NON_TR"})
                self.assertEqual(response.status_code, 200)
                response = client.post("/api/device/v1/observations", content=b"fake", headers={
                    "Content-Type": "image/jpeg", "Authorization": f"Bearer {DEVICE_AUTH_TOKEN}",
                    "X-Device-Id": "d", "X-Session-Id": "s", "X-Request-Id": "r",
                })
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()["decision"], "allow")
                self.assertIsNone(response.json()["ocr"]["country_hint"])
                snapshot = client.get("/api/plate-routing").json()
                self.assertEqual(snapshot["non_tr_allowed_plates"], ["AB123CD"])
                self.assertEqual(snapshot["observations"][0]["plate_classification"]["plate_type"], "NON_TR")
            with TestClient(app, client=("192.0.2.1", 1234)) as remote:
                self.assertEqual(remote.get("/api/plate-routing").status_code, 403)
                self.assertEqual(remote.post("/api/plates/add", json={
                    "plate": "AB123CD", "plate_type": "NON_TR"}).status_code, 403)

    def test_local_image_demo(self):
        class OCR:
            def recognize(self, image, roi=None):
                return SimpleNamespace(normalized_text="AB123CD", raw_text="AB123CD",
                    confidence=.99, status="ok", error=None)
        with tempfile.TemporaryDirectory() as tmp:
            app = create_app(str(Path(tmp) / "test.sqlite3"), OCR())
            with TestClient(app, client=("127.0.0.1", 1234)) as client:
                client.post("/api/plates/add", json={"plate": "AB123CD", "plate_type": "NON_TR"})
                result = client.post("/api/demo/plate-image", content=b"image",
                    headers={"Content-Type": "image/jpeg"})
                self.assertEqual(result.status_code, 200)
                self.assertEqual(result.json()["decision"], "allow")
                self.assertEqual(result.json()["plate_classification"]["plate_type"], "NON_TR")
                self.assertEqual(client.post("/api/demo/plate-image", content=b"x").status_code, 415)
            with TestClient(app, client=("192.0.2.1", 1234)) as client:
                self.assertEqual(client.post("/api/demo/plate-image", content=b"x",
                    headers={"Content-Type": "image/jpeg"}).status_code, 403)

    def test_presentation_jpeg_with_real_ocr(self):
        from unittest.mock import patch
        from backend.ocr import FastPlateOCRAdapter
        root = Path(__file__).resolve().parents[1]
        model = root / "data/models/cct_s_v2_global.onnx"
        if not model.is_file():
            self.skipTest("Local OCR model required")
        image = (root / "docs/demo-plates/82-ABC-123.jpg").read_bytes()
        with tempfile.TemporaryDirectory() as tmp, patch("backend.fastapi_app.LAST_IMAGE", Path(tmp) / "last.jpg"):
            app = create_app(str(Path(tmp) / "test.sqlite3"), FastPlateOCRAdapter())
            with TestClient(app, client=("127.0.0.1", 1234)) as client:
                headers = {"Content-Type": "image/jpeg"}
                denied = client.post("/api/demo/plate-image", content=image, headers=headers).json()
                self.assertEqual(denied["plate"], "82ABC123")
                self.assertEqual(denied["plate_classification"]["plate_type"], "NON_TR")
                self.assertEqual(denied["decision"], "deny")
                self.assertEqual(client.post("/api/plates/add", json={
                    "plate": "82 ABC 123", "plate_type": "NON_TR"}).status_code, 200)
                allowed = client.post("/api/demo/plate-image", content=image, headers=headers).json()
                self.assertEqual(allowed["decision"], "allow")


@unittest.skipUnless(AVAILABLE, "FastAPI and OCR dependencies required")
class PartialReadTests(unittest.TestCase):
    def test_partial_tr_read_does_not_become_non_tr(self):
        """Tüm karede eksik okunan TR plaka (06TST) NON_TR sayılıp izinli aracı reddetmemeli."""
        import numpy as np
        from backend import fastapi_app

        def res(text, conf=.99):
            return SimpleNamespace(raw_text=text, normalized_text=text, confidence=conf, status="ok",
                                   country_hint=None, country_prob=None, error=None, engine="fake",
                                   model_name="fake", latency_ms=1, plate_localized=True)

        class OCR:
            def recognize(self, image, roi=None):
                return res("06TST02") if getattr(image, "shape", (0, 0))[1] < 640 else res("06TST")

        frame = np.zeros((480, 640, 3), np.uint8)
        frame[200:260, 150:450] = 255
        ok, jpg = cv2.imencode(".jpg", frame)
        with tempfile.TemporaryDirectory() as tmp:
            fastapi_app.LAST_IMAGE = Path(tmp) / "son.jpg"
            self.assertEqual(fastapi_app._plaka_oku(OCR(), jpg.tobytes(), None).normalized_text, "06TST02")
