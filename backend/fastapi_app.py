"""FastAPI device and demo adapter.

Provides authenticated device endpoints for real JPEG observations and telemetry,
while preserving backwards-compatible demo endpoints.
"""

from __future__ import annotations

import hashlib
import ipaddress
import json
import os
import uuid
from pathlib import Path
from typing import Annotated, Any

from fastapi import Depends, FastAPI, Header, HTTPException, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from .domain import CONFIDENCE_THRESHOLD, validate_observation
from .ocr import BasePlateOCR, get_ocr_engine
from .store import Conflict, Store

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DB = os.environ.get("PLATE_DB_PATH", str(ROOT / "data" / "demo.sqlite3"))
MAX_JPEG_BYTES = 512_000  # 500 KB limit for embedded camera capture
DEVICE_AUTH_TOKEN = os.environ.get("DEVICE_AUTH_TOKEN", "smart-barrier-device-key-2026")
# Sabit kamera: plaka hep kadrajın aynı yerinde. PLATE_ROI="x0,y0,x1,y1" ile bu bölge kırpılıp OCR'a verilir.
def _env_roi():
    v = os.environ.get("PLATE_ROI", "").strip()
    try:
        r = [int(x) for x in v.split(",")] if v else None
        return r if r and len(r) == 4 else None
    except ValueError:
        return None
LAST_IMAGE = Path(os.environ.get("PLATE_LAST_IMAGE_PATH", str(ROOT / "data" / "son_goruntu.jpg")))
AYNA = os.environ.get("AYNA", "0") == "1"


def _plaka_adaylari(img):
    """Plakaya benzeyen bölgeler: parlak, yatay dikdörtgenler (eğikse düzeltilmiş) + kaba pencereler."""
    import cv2
    import numpy as np
    H, W = img.shape[:2]
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    blur = cv2.GaussianBlur(gray, (5, 5), 0)
    adaylar = []
    for thr in (cv2.threshold(blur, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)[1],
                cv2.adaptiveThreshold(blur, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY, 51, -10)):
        thr = cv2.morphologyEx(thr, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (9, 3)))
        cnts, _ = cv2.findContours(thr, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        for c in cnts:
            (cx, cy), (rw, rh), ang = cv2.minAreaRect(c)
            if rw < rh:
                rw, rh, ang = rh, rw, ang + 90
            if rw < 50 or rh < 12 or not (2.0 <= rw / max(rh, 1) <= 8.0) or rw * rh > 0.6 * W * H:
                continue
            M = cv2.getRotationMatrix2D((cx, cy), ang, 1.0)
            rot = cv2.warpAffine(img, M, (W, H), borderMode=cv2.BORDER_REPLICATE)
            pw, ph = rw * 1.12, rh * 1.35
            x0, y0 = int(max(0, cx - pw / 2)), int(max(0, cy - ph / 2))
            x1, y1 = int(min(W, cx + pw / 2)), int(min(H, cy + ph / 2))
            adaylar.append((rw * rh, rot[y0:y1, x0:x1]))
    adaylar.sort(key=lambda t: -t[0])
    out = [a[1] for a in adaylar[:12]]
    for fw in (0.4, 0.55):
        for fh in (0.18, 0.26):
            bw, bh = int(W * fw), int(H * fh)
            for y in range(0, H - bh + 1, max(8, bh // 2)):
                for x in range(0, W - bw + 1, max(8, bw // 3)):
                    out.append(img[y:y + bh, x:x + bw])
    return out


def _plaka_oku(engine, image_bytes, roi):
    """Görüntüyü düzeltir, plakayı kadrajda yatay bantlar halinde arar, en güvenilir okumayı döndürür."""
    import cv2
    import numpy as np
    from .plate_routing import classify_plate
    img = cv2.imdecode(np.frombuffer(image_bytes, np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        return engine.recognize(image_bytes)
    if AYNA:
        img = cv2.flip(img, 1)
    try:
        LAST_IMAGE.parent.mkdir(parents=True, exist_ok=True)
        LAST_IMAGE.write_bytes(cv2.imencode('.jpg', img)[1].tobytes())
    except Exception:
        pass
    if roi is not None:
        r = engine.recognize(img, roi=roi)
        if r.status == "ok":
            return r
    # Türk biçimine uyan okuma önceliklidir: TR plakanın eksik okunmuş hâli (ör. "06TST")
    # NON_TR biçimine de uyduğu için, önce tüm adaylarda geçerli bir TR okuması aranır.
    full = engine.recognize(img)
    if full.status == "ok" and classify_plate(full.normalized_text) == "TR":
        return full
    best_tr = best_other = None
    if full.status == "ok" and classify_plate(full.normalized_text) == "NON_TR":
        il = full.normalized_text[:2]
        # Yalnız TR il koduyla başlayan (eksik okunmuş olabilecek) yabancı okumalarda kırpıntılara bakılır.
        if not (il.isdigit() and 1 <= int(il) <= 81):
            return full
        best_other = full
    for crop in _plaka_adaylari(img):
        if crop.size == 0:
            continue
        r = engine.recognize(crop)
        if r.status != "ok":
            continue
        kind = classify_plate(r.normalized_text)
        if kind == "TR":
            if best_tr is None or r.confidence > best_tr.confidence:
                best_tr = r
                if best_tr.confidence >= 0.97:
                    return best_tr
        elif kind == "NON_TR" and (best_other is None or r.confidence > best_other.confidence):
            best_other = r
    if best_tr is not None and best_tr.confidence >= CONFIDENCE_THRESHOLD:
        return best_tr
    if best_other is not None and best_other.confidence >= CONFIDENCE_THRESHOLD:
        return best_other
    return best_tr or best_other or full


class ObservationMetadata(BaseModel):
    device_id: str = Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    session_id: str = Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    request_id: str = Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    deadline_ms: int | None = Field(default=None, ge=100, le=60000)
    roi: list[int] | None = Field(default=None)


class DeviceEventRequest(BaseModel):
    device_id: str = Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    session_id: str = Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    event_id: str = Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    event_type: str = Field(min_length=1, max_length=64)
    barrier_state: str | None = None
    details: dict[str, Any] | None = None


def create_app(db_path: str = DEFAULT_DB, ocr_engine: BasePlateOCR | None = None) -> FastAPI:
    store = Store(db_path)
    if ocr_engine is None:
        ocr_engine = get_ocr_engine("fast-plate-ocr")

    app = FastAPI(
        title="Smart Plate Barrier Backend",
        version="0.2.0",
        description="Unified backend providing demo endpoints and authenticated device adapter.",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://127.0.0.1:3000", "http://localhost:3000", "http://127.0.0.1:8080"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    def verify_device_auth(
        authorization: Annotated[str | None, Header()] = None,
        x_device_token: Annotated[str | None, Header()] = None,
    ):
        token = None
        if authorization and authorization.startswith("Bearer "):
            token = authorization[7:].strip()
        elif x_device_token:
            token = x_device_token.strip()

        expected = os.environ.get("DEVICE_AUTH_TOKEN", DEVICE_AUTH_TOKEN)
        if not token or token != expected:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="invalid or missing device credentials",
            )
        return token

    # ---------------- Demo Endpoints (Preserved for compatibility) ----------------

    @app.get("/api/son-goruntu")
    def son_goruntu():
        if not LAST_IMAGE.is_file():
            raise HTTPException(status_code=404, detail="henuz goruntu yok")
        return Response(content=LAST_IMAGE.read_bytes(), media_type="image/jpeg")

    @app.get("/api/health")
    def health():
        return {"status": "ok", "version": "0.2.0", "mode": "device_and_simulation"}

    @app.get("/api/state")
    def get_state():
        return store.snapshot()

    @app.post("/api/demo/scan")
    async def demo_scan(request: Request):
        try:
            body = await request.json()
            return store.scan(body)
        except Conflict as exc:
            raise HTTPException(status_code=409, detail=str(exc))
        except (ValueError, TypeError) as exc:
            raise HTTPException(status_code=400, detail=str(exc))

    @app.post("/api/demo/clear")
    def demo_clear():
        return store.clear()

    def require_local_operator(request: Request):
        try:
            local = ipaddress.ip_address(request.client.host).is_loopback if request.client else False
        except ValueError:
            local = False
        if not local:
            raise HTTPException(status_code=403, detail="local operator access required")

    @app.post("/api/demo/plate-image")
    async def demo_plate_image(request: Request):
        require_local_operator(request)
        if request.headers.get("content-type", "").split(";")[0].lower() != "image/jpeg":
            raise HTTPException(status_code=415, detail="JPEG image required")
        image = await request.body()
        if not image or len(image) > MAX_JPEG_BYTES:
            raise HTTPException(status_code=400, detail="empty or oversized JPEG")
        result = _plaka_oku(ocr_engine, image, None)
        return store.record_device_observation(
            "local-demo", "presentation", uuid.uuid4().hex,
            hashlib.sha256(image).hexdigest(), result,
        )

    @app.get("/api/plate-routing")
    def get_plate_routing(request: Request):
        require_local_operator(request)
        return {**store.routing_snapshot(), "routing_mode": "format"}

    @app.post("/api/plates/add")
    async def add_plate(request: Request):
        try:
            body = await request.json()
            if not isinstance(body, dict):
                raise ValueError("JSON object required")
            if body.get("plate_type", "TR") != "TR":
                require_local_operator(request)
            return store.change_plate(body.get("plate"), add=True, plate_type=body.get("plate_type", "TR"))
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

    @app.post("/api/plates/remove")
    async def remove_plate(request: Request):
        try:
            body = await request.json()
            if not isinstance(body, dict):
                raise ValueError("JSON object required")
            if body.get("plate_type", "TR") != "TR":
                require_local_operator(request)
            return store.change_plate(body.get("plate"), add=False, plate_type=body.get("plate_type", "TR"))
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

    @app.post("/api/system")
    async def set_system(request: Request):
        """Otomatik algılamayı aç/kapat (sunum sırasında boşuna tetiklenmesin diye)."""
        try:
            body = await request.json()
            return store.set_system_enabled(body.get("enabled") if isinstance(body, dict) else None)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

    # ---------------- Authenticated Device Adapter Endpoints ----------------

    @app.get("/api/device/v1/config")
    def device_config(_auth: str = Depends(verify_device_auth)):
        """Cihazın periyodik okuduğu ayarlar. system_enabled=false iken cihaz otomatik tetiklemez."""
        return {"protocol_version": "1.0", "system_enabled": store.system_enabled()}

    @app.post("/api/device/v1/observations")
    async def device_observation(
        request: Request,
        _auth: str = Depends(verify_device_auth),
        x_device_id: Annotated[str | None, Header()] = None,
        x_session_id: Annotated[str | None, Header()] = None,
        x_request_id: Annotated[str | None, Header()] = None,
        x_deadline_ms: Annotated[int | None, Header()] = None,
    ):
        content_type = request.headers.get("content-type", "").split(";")[0].strip().lower()

        roi = None
        if content_type == "image/jpeg":
            # Raw JPEG stream with metadata in HTTP headers
            if not x_device_id or not x_session_id or not x_request_id:
                raise HTTPException(
                    status_code=400,
                    detail="missing required headers: X-Device-Id, X-Session-Id, X-Request-Id",
                )
            device_id, session_id, request_id = x_device_id, x_session_id, x_request_id
            image_bytes = await request.body()
        elif content_type == "multipart/form-data":
            # Multipart form upload
            form = await request.form()
            try:
                metadata_field = form.get("metadata")
                image_field = form.get("image")

                if not metadata_field or not image_field:
                    raise HTTPException(
                        status_code=400,
                        detail="multipart form must contain 'metadata' (JSON) and 'image' (file)",
                    )

                try:
                    meta_dict = json.loads(metadata_field) if isinstance(metadata_field, str) else {}
                    meta = ObservationMetadata(**meta_dict)
                    device_id, session_id, request_id = meta.device_id, meta.session_id, meta.request_id
                    roi = meta.roi
                except Exception as exc:
                    raise HTTPException(status_code=400, detail=f"invalid metadata: {exc}")

                image_bytes = await image_field.read()
            finally:
                for v in form.values():
                    if hasattr(v, "close"):
                        await v.close()
        else:
            raise HTTPException(
                status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                detail="expected image/jpeg or multipart/form-data",
            )

        if len(image_bytes) == 0:
            raise HTTPException(status_code=400, detail="empty image payload")
        if len(image_bytes) > MAX_JPEG_BYTES:
            raise HTTPException(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                detail=f"image exceeds maximum allowed size ({MAX_JPEG_BYTES} bytes)",
            )

        image_sha256 = hashlib.sha256(image_bytes).hexdigest()
        if roi is None:
            roi = _env_roi()
        ocr_res = _plaka_oku(ocr_engine, image_bytes, roi)

        try:
            record = store.record_device_observation(
                device_id=device_id,
                session_id=session_id,
                request_id=request_id,
                image_sha256=image_sha256,
                ocr_result=ocr_res,
            )
            # Add OCR telemetry details
            record["ocr"] = {
                "engine": ocr_res.engine,
                "model": ocr_res.model_name,
                "latency_ms": ocr_res.latency_ms,
                "raw_text": ocr_res.raw_text,
                "country_hint": None,
            }
            return record
        except Conflict as exc:
            raise HTTPException(status_code=409, detail=str(exc))

    @app.post("/api/device/v1/events")
    async def device_event(
        req: DeviceEventRequest,
        _auth: str = Depends(verify_device_auth),
    ):
        result = store.record_device_event(
            device_id=req.device_id,
            session_id=req.session_id,
            event_id=req.event_id,
            event_type=req.event_type,
            details={"barrier_state": req.barrier_state, **(req.details or {})},
        )
        return {"status": "ok", **result}

    return app


app = create_app()
