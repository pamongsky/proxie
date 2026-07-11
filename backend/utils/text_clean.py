"""Text cleaning helpers untuk output AI."""
import re


def strip_dashes(text: str) -> str:
    """Ganti em-dash (—) dan en-dash (–) dengan koma atau titik.

    Aturan:
    - " — " (em-dash dengan spasi) → ", " (koma-spasi)
    - " – " (en-dash dengan spasi) → ", "
    - "—" tanpa spasi (mid-word / start line) → " "
    - "–" tanpa spasi → "-"
    """
    if not text:
        return text
    # Em-dash with surrounding spaces → comma space
    text = re.sub(r"\s+—\s+", ", ", text)
    text = re.sub(r"\s+–\s+", ", ", text)
    # Em/en dash without spaces → simple hyphen
    text = text.replace("—", "-")
    text = text.replace("–", "-")
    # Cleanup double spaces
    text = re.sub(r" {2,}", " ", text)
    # Cleanup ", ," → ","
    text = re.sub(r",\s*,", ",", text)
    return text


def clean_ai_output(text: str) -> str:
    """Standard cleaning untuk semua output AI."""
    if not text:
        return text
    return strip_dashes(text).strip()
