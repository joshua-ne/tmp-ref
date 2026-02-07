"""DWG translation pipeline built on ezdxf and ODA File Converter.

The module reads a DWG via odafc, translates text-bearing entities using the
lightweight text helpers, and exports a new DWG at the requested version.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Iterable, Tuple

from ezdxf.addons import odafc

from dxf_cleaner import clean_document
from translator import translate_text

TranslateTextFn = Callable[[str], Tuple[str, bool]]

# Supported entity types and how to get/set their textual content.
TEXT_ACCESSORS: dict[str, Tuple[Callable, Callable]] = {
    "TEXT": (lambda e: e.dxf.text, lambda e, value: setattr(e.dxf, "text", value)),
    "MTEXT": (lambda e: e.text, lambda e, value: setattr(e, "text", value)),
    "ATTRIB": (lambda e: e.dxf.text, lambda e, value: setattr(e.dxf, "text", value)),
    "ATTDEF": (lambda e: e.dxf.text, lambda e, value: setattr(e.dxf, "text", value)),
}


@dataclass
class TranslationStats:
    processed: int = 0
    translated: int = 0
    skipped: int = 0


@dataclass
class DwgTranslationReport(TranslationStats):
    input_path: Path | None = None
    output_path: Path | None = None
    target_version: str = ""


def _iter_text_entities(doc) -> Iterable[Tuple[object, Callable, Callable]]:
    """
    Yield entities that carry translatable text across layouts and block definitions.

    Some drawings place text inside block definitions instead of the active
    model/paper space; we iterate all layouts and blocks to ensure translation
    is applied everywhere. Handles are used to avoid double-processing.
    """
    seen_handles: set[str] = set()

    def maybe_yield(entity):
        dxftype = entity.dxftype()
        accessors = TEXT_ACCESSORS.get(dxftype)
        if not accessors:
            return None

        handle = getattr(entity.dxf, "handle", None)
        if handle and handle in seen_handles:
            return None
        if handle:
            seen_handles.add(handle)

        getter, setter = accessors
        return entity, getter, setter

    for layout in doc.layouts:
        for entity in layout:
            candidate = maybe_yield(entity)
            if candidate:
                yield candidate

    for block in doc.blocks:
        for entity in block:
            candidate = maybe_yield(entity)
            if candidate:
                yield candidate


def translate_doc_text(
    doc,
    translate_fn: TranslateTextFn = translate_text,
) -> TranslationStats:
    """Translate text for supported entities inside an ezdxf document."""
    stats = TranslationStats()

    for entity, getter, setter in _iter_text_entities(doc):
        original_text = getter(entity) or ""
        stats.processed += 1

        translated_text, changed = translate_fn(original_text)
        if changed:
            setter(entity, translated_text)
            stats.translated += 1
        else:
            stats.skipped += 1

    return stats


