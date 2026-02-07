"""Utilities to normalize legacy DXF text encoding into plain Unicode.

The logic is adapted from ``clean_dxf_text.py`` but packaged for reuse inside
the translation pipeline.
"""

from __future__ import annotations

import re
from typing import Dict, Set

from decode_mif import decode_mif_text

# Matches consecutive \M+XXXX sequences
MSEQ_PATTERN = re.compile(r"(?:\\M\+[0-9A-Fa-f]{4,6})+")

# Matches \U+XXXX
U_PATTERN = re.compile(r"\\U\+([0-9A-Fa-f]{4})")

# Supported text-bearing DXF entity types
TEXT_TYPES = {"TEXT", "MTEXT", "ATTRIB", "ATTDEF"}


def strip_mtext_format(text: str) -> str:
    """Remove common MTEXT control codes, keeping only content."""
    text = re.sub(r"\{\\f[^;]*;", "", text)  # drop font block prefix
    text = re.sub(r"\{\\[^;]*;", "", text)  # drop other block prefixes
    text = text.replace("\\P", "\n")
    text = re.sub(r"\\[ACcHWQTpw][^\\;]*;?", "", text)  # widths/heights/colors
    text = text.replace("{", "").replace("}", "")
    return text


def decode_u_plus_to_bytes(text: str) -> bytearray:
    r"""Convert \U+00XX to single bytes; others as latin1 bytes."""
    out = bytearray()
    i = 0
    length = len(text)
    while i < length:
        if text[i : i + 3] == r"\U+" and i + 7 <= length:
            hex_str = text[i + 3 : i + 7]
            try:
                out.append(int(hex_str[2:], 16))
            except ValueError:
                out.extend(text[i].encode("latin1", errors="ignore"))
            i += 7
        else:
            out.extend(text[i].encode("latin1", errors="ignore"))
            i += 1
    return out


def decode_percent_codes(text: str) -> str:
    """Handle AutoCAD %% codes."""
    return (
        text.replace("%%c", "Ø")
        .replace("%%C", "Ø")
        .replace("%%d", "°")
        .replace("%%D", "°")
        .replace("%%p", "±")
        .replace("%%P", "±")
    )


def symbol_replace(text: str) -> str:
    symbol_map = {'Ø': '∅'}  # 可扩展
    for src, tgt in symbol_map.items():
        text = text.replace(src, tgt)
    return text


def decode_dxf_text(raw: str,) -> str:
    """Clean and decode a single DXF text field into Unicode."""
    if not raw:
        return raw
    s = strip_mtext_format(raw)
    decoded = decode_mif_text(s)
    decoded = decode_percent_codes(decoded)
    decoded = symbol_replace(decoded)
    return decoded.strip()


def clean_document(
    doc,
    *,
    encoding: str = "gbk",
    mseq_map: Dict[str, str] | None = None,
    mseq_seen: Set[str] | None = None,
) -> None:
    """Apply decoding to all text-bearing entities within a DXF document."""

    def process(entity):
        if entity.dxftype() not in TEXT_TYPES:
            return
        if entity.dxftype() == "MTEXT":
            raw = entity.text
            decoded = decode_dxf_text(raw)
            entity.text = decoded
        else:
            raw = entity.dxf.text
            decoded = decode_dxf_text(raw)
            entity.dxf.text = decoded

        # print(f"RAW: {raw}\nDECODED: {decoded}\n===")

    for layout in doc.layouts:
        for entity in layout:
            process(entity)

    for block in doc.blocks:
        for entity in block:
            process(entity)


__all__ = [
    "clean_document",
    "decode_dxf_text",
    "strip_mtext_format",
    "decode_u_plus_to_bytes",
    "decode_percent_codes",
]
