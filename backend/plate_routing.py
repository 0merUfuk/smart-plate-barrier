"""Simple format-based routing for the local presentation demo."""
import re
from .domain import normalize_plate

# Madde 34 kapsamındaki standart sivil biçimler. Özel/geçici plakalar kapsam dışı.
STANDARD_TR_PLATE = re.compile(
    r"(?:0[1-9]|[1-7][0-9]|8[01])"
    r"(?:[A-Z][0-9]{4,5}|[A-Z]{2}[0-9]{3,4}|[A-Z]{3}[0-9]{2,3})\Z"
)

# Latin letters and digits, optionally separated by spaces or hyphens.
FOREIGN_PLATE = re.compile(r"[A-Z0-9]{3,16}\Z")


def normalize_non_tr_plate(text: str) -> str:
    plate = normalize_plate(text).replace("-", "")
    if not FOREIGN_PLATE.fullmatch(plate) or not any(c.isalpha() for c in plate) or not any(c.isdigit() for c in plate):
        raise ValueError("NON_TR plate must contain 3–16 Latin letters and digits")
    return plate


def classify_plate(text: str) -> str:
    """Format estimate only. A foreign plate can share a Turkish format."""
    try:
        plate = normalize_plate(text).replace("-", "")
        if STANDARD_TR_PLATE.fullmatch(plate):
            return "TR"
        normalize_non_tr_plate(plate)
        return "NON_TR"
    except ValueError:
        return "UNKNOWN"
