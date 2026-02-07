"""High-level DWG → DXF → text-clean → translate → DXF → DWG pipeline."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Tuple

from ezdxf.addons import odafc

from dxf_cleaner import clean_document
from dwg_translator import translate_doc_text
from translator import translate_text

TranslateTextFn = Callable[[str], Tuple[str, bool]]


@dataclass
class PipelineReport:
    input_path: Path
    cleaned: bool
    processed: int
    translated: int
    skipped: int
    output_path: Path
    target_version: str


def dwg_to_doc(input_path: Path):
    """Step 1/2: DWG → internal DXF document via ODA."""
    return odafc.readfile(str(input_path))


def clean_dxf_text(doc) -> None:
    """Step 3: normalize DXF text encoding to pure Unicode."""
    clean_document(doc)


def translate_dxf_text(doc, translate_fn: TranslateTextFn = translate_text):
    """Step 4/5: translate text entities in-place on the DXF document."""
    return translate_doc_text(doc, translate_fn=translate_fn)


def doc_to_dwg(doc, output_path: Path, *, target_version: str = "R2018") -> None:
    """Step 6: internal DXF document → DWG."""
    odafc.export_dwg(
        doc,
        filename=str(output_path),
        version=target_version,
        audit=True,
        replace=True,
    )


def run_full_pipeline(
    input_path: Path,
    output_path: Path | None = None,
    *,
    encoding: str = "gbk",
    target_version: str = "R2018",
    translate_fn: TranslateTextFn = translate_text,
) -> PipelineReport:
    """Run the complete DWG translation pipeline end to end."""
    input_path = Path(input_path)
    if output_path is None:
        suffix = input_path.suffix or ".dwg"
        output_path = input_path.with_name(f"{input_path.stem}_translated{suffix}")
    else:
        output_path = Path(output_path)

    doc = dwg_to_doc(input_path)
    clean_dxf_text(doc)
    stats = translate_dxf_text(doc, translate_fn=translate_fn)
    doc_to_dwg(doc, output_path, target_version=target_version)

    return PipelineReport(
        input_path=input_path,
        cleaned=True,
        processed=stats.processed,
        translated=stats.translated,
        skipped=stats.skipped,
        output_path=output_path,
        target_version=target_version,
    )


__all__ = [
    "PipelineReport",
    "dwg_to_doc",
    "clean_dxf_text",
    "translate_dxf_text",
    "doc_to_dwg",
    "run_full_pipeline",
]

