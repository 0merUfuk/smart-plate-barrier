"""Generate the fictional presentation plate without official seals or country marks."""
from pathlib import Path

import cv2
import numpy as np


def main():
    out = Path(__file__).resolve().parents[1] / "docs" / "demo-plates"
    out.mkdir(parents=True, exist_ok=True)
    scale = 4
    width, height = 520 * scale, 110 * scale
    image = np.full((height, width, 3), 255, dtype=np.uint8)
    cv2.rectangle(image, (3 * scale, 3 * scale), (width - 3 * scale, height - 3 * scale),
                  (15, 15, 15), 2 * scale, cv2.LINE_AA)
    text = "82 ABC 123"
    font, size, thickness = cv2.FONT_HERSHEY_SIMPLEX, 2.05 * scale, 4 * scale
    (text_width, text_height), _ = cv2.getTextSize(text, font, size, thickness)
    origin = ((width - text_width) // 2, (height + text_height) // 2 - scale)
    cv2.putText(image, text, origin, font, size, (10, 10, 10), thickness, cv2.LINE_AA)
    target = out / "82-ABC-123.jpg"
    if not cv2.imwrite(str(target), image, [cv2.IMWRITE_JPEG_QUALITY, 95]):
        raise RuntimeError(f"Could not write {target}")
    print(target)


if __name__ == "__main__":
    main()
