import tempfile
import unittest
from pathlib import Path

try:
    from fastapi.testclient import TestClient
    from backend.fastapi_app import create_app
    HAS_DEPS = True
except ImportError:
    HAS_DEPS = False

AUTH_HEADER = {"Authorization": "Bearer smart-barrier-device-key-2026"}


@unittest.skipUnless(HAS_DEPS, "FastAPI and TestClient required")
class SystemToggleTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.NamedTemporaryFile(suffix=".sqlite3", delete=False)
        self.tmp.close()
        self.client = TestClient(create_app(db_path=self.tmp.name, ocr_engine=object()))

    def tearDown(self):
        self.client.close()
        Path(self.tmp.name).unlink(missing_ok=True)

    def test_default_enabled_in_state_and_device_config(self):
        self.assertTrue(self.client.get("/api/state").json()["system_enabled"])
        resp = self.client.get("/api/device/v1/config", headers=AUTH_HEADER)
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.json()["system_enabled"])

    def test_toggle_persists_and_device_sees_it(self):
        resp = self.client.post("/api/system", json={"enabled": False})
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json(), {"system_enabled": False})
        self.assertFalse(self.client.get("/api/state").json()["system_enabled"])
        self.assertFalse(self.client.get("/api/device/v1/config", headers=AUTH_HEADER).json()["system_enabled"])
        self.client.post("/api/system", json={"enabled": True})
        self.assertTrue(self.client.get("/api/device/v1/config", headers=AUTH_HEADER).json()["system_enabled"])

    def test_invalid_body_rejected(self):
        for body in ({"enabled": "false"}, {}, [1]):
            self.assertEqual(self.client.post("/api/system", json=body).status_code, 400)

    def test_device_config_requires_auth(self):
        self.assertEqual(self.client.get("/api/device/v1/config").status_code, 401)
