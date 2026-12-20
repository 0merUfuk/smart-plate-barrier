"""Download and verify the model used by the local OCR adapter."""
from hashlib import sha256
from pathlib import Path
from shutil import copyfile
from tempfile import TemporaryDirectory

MODEL_HASHES = {
    "cct_s_v2_global.onnx": "384bbbd2cea3ef54761d3df70822ef3a349ee1a112aeafddbe0e3ba06bc6e47b",
    "cct_s_v2_global_plate_config.yaml": "0335c74a305173bb6f393efed0fde03cadeaa0b649ed8e19f431016d8232d0a6",
}
MODEL_DIR = Path(__file__).resolve().parents[1] / "data" / "models"


def verify(path: Path, expected: str) -> None:
    if sha256(path.read_bytes()).hexdigest() != expected:
        raise ValueError(f"Model checksum mismatch: {path}")


def main():
    for name, expected in MODEL_HASHES.items():
        path = MODEL_DIR / name
        if path.exists():
            verify(path, expected)
    if all((MODEL_DIR / name).is_file() for name in MODEL_HASHES):
        print("OCR model verified.")
        return

    from fast_plate_ocr.inference import hub

    with TemporaryDirectory() as temp:
        hub.download_model("cct-s-v2-global-model", save_directory=Path(temp))
        for name, expected in MODEL_HASHES.items():
            verify(Path(temp) / name, expected)
        MODEL_DIR.mkdir(parents=True, exist_ok=True)
        for name in MODEL_HASHES:
            target = MODEL_DIR / name
            if not target.exists():
                copyfile(Path(temp) / name, target)
    print("OCR model downloaded and verified.")


if __name__ == "__main__":
    main()
