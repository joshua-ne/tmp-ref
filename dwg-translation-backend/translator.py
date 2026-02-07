"""Text translation helpers for DXF text entities.

Assumes text has already been cleaned to proper Unicode (see dxf_cleaner).
Only handles:
  - 中文检测
  - 单行/多行翻译调度
  - 保留简单格式标记（如 \\P 换行）
"""

from __future__ import annotations

from typing import Callable, Tuple

from mock_translation import is_chinese, mock_zh_to_vi

TranslateFunc = Callable[[str], str]


def _has_cjk(text: str) -> bool:
    return any(is_chinese(ch) for ch in text)


def contains_chinese(text: str) -> bool:
    """Return True if any character in text is a Chinese ideograph."""
    return _has_cjk(text)


def translate_line(
    line: str, translate_fn: TranslateFunc = mock_zh_to_vi
) -> Tuple[str, bool]:
    """
    Translate a single line if it contains Chinese characters.

    Returns the translated line and a boolean indicating whether a change was
    made.
    """
    if not _has_cjk(line):
        return line, False
    translated = translate_fn(line)
    return translated, translated != line


def translate_text(
    text: str,
    translate_fn: TranslateFunc = mock_zh_to_vi,
) -> Tuple[str, bool]:
    """
    Translate cleaned DXF text.

    - If包含中文则调用 translate_fn。
    - 保留换行，逐行检测，逐行翻译，不再处理格式控制码。
    """
    if text == "":
        return text, False
    # preserve newlines
    lines = text.splitlines(keepends=True)
    out: list[str] = []
    changed = False
    for line in lines:
        translated, line_changed = translate_line(line, translate_fn=translate_fn)
        out.append(translated)
        changed = changed or line_changed
    return "".join(out), changed


__all__ = [
    "contains_chinese",
    "translate_line",
    "translate_text",
    "TranslateFunc",
]
