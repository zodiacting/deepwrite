#!/usr/bin/env python3
"""Regenerate apps/desktop/src/extras/fanqie/font-map.ts.

Fanqie renders chapter text with a subset of SourceHanSansSC-Normal and swaps
common characters for private-use code points. The subset is shared by every
book, so one bitmap comparison against the reference font recovers the map.

Usage:
  python3 tools/fanqie-font-map/generate.py \
    --font /path/to/<asset-hash>.woff2 \
    --hash <asset-hash> \
    --out apps/desktop/src/extras/fanqie/font-map.ts

Requires fontTools, Pillow and numpy. The reference font is downloaded once to
tools/fanqie-font-map/.cache/ when --reference is omitted.
"""

from __future__ import annotations

import argparse
import urllib.request
from pathlib import Path

import numpy as np
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

REFERENCE_URL = (
    "https://raw.githubusercontent.com/adobe-fonts/source-han-sans/release/"
    "SubsetOTF/CN/SourceHanSansCN-Normal.otf"
)
SIZE = 96
CANVAS = 160
GRID = 32


def render(font_path: Path, char: str) -> np.ndarray | None:
    font = ImageFont.truetype(str(font_path), SIZE)
    image = Image.new("L", (CANVAS, CANVAS), 0)
    ImageDraw.Draw(image).text(
        (CANVAS // 2, CANVAS // 2), char, font=font, fill=255, anchor="mm"
    )
    array = np.asarray(image)
    ys, xs = np.where(array > 30)
    if len(xs) == 0:
        return None
    cropped = array[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
    resized = Image.fromarray(cropped).resize((GRID, GRID), Image.BILINEAR)
    vector = np.asarray(resized, dtype=np.float32) / 255.0
    return vector.reshape(-1)


def ensure_reference(path: Path) -> Path:
    if path.exists():
        return path
    path.parent.mkdir(parents=True, exist_ok=True)
    print(f"downloading reference font -> {path}")
    with urllib.request.urlopen(REFERENCE_URL, timeout=120) as response:
        path.write_bytes(response.read())
    return path


def build_reference(reference: Path) -> tuple[np.ndarray, list[int]]:
    codes = list(range(0x4E00, 0xA000)) + list(range(0x20, 0x7F))
    vectors: list[np.ndarray] = []
    kept: list[int] = []
    for code in codes:
        vector = render(reference, chr(code))
        if vector is None:
            continue
        vectors.append(vector)
        kept.append(code)
    return np.stack(vectors), kept


def convert_woff2(font_path: Path) -> Path:
    if font_path.suffix.lower() != ".woff2":
        return font_path
    target = font_path.with_suffix(".otf")
    font = TTFont(str(font_path))
    font.flavor = None
    font.save(str(target))
    return target


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--font", required=True, type=Path)
    parser.add_argument("--hash", required=True)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--reference", type=Path, default=None)
    args = parser.parse_args()

    reference = ensure_reference(
        args.reference
        or Path(__file__).resolve().parent / ".cache" / "SourceHanSansCN-Normal.otf"
    )
    reference_vectors, reference_codes = build_reference(reference)
    norms = np.linalg.norm(reference_vectors, axis=1) + 1e-6

    obfuscated = convert_woff2(args.font)
    subset = TTFont(str(obfuscated))
    cmap = subset.getBestCmap()
    entries: list[tuple[int, str]] = []
    for code in sorted(cmap):
        vector = render(obfuscated, chr(code))
        if vector is None:
            continue
        norm = float(np.linalg.norm(vector))
        if norm <= 1e-6:
            continue
        similarity = reference_vectors @ vector / (norms * norm)
        best = int(np.argmax(similarity))
        entries.append((code, chr(reference_codes[best])))

    lines = [f'  "U+{code:04X}": "{char}"' for code, char in entries]
    body = ",\n".join(lines)
    source = f'''/**
 * 番茄小说网页正文的字体混淆映射。
 *
 * 站点把常用字替换成私用区码位，并用一个 SourceHanSansSC 子集字体渲染。
 * 该字体对所有书籍使用同一份子集（文件名 {args.hash}.woff2），因此映射是全局稳定的。
 * 生成方式见 `tools/fanqie-font-map/generate.py`：按字形位图把混淆字体与
 * 思源黑体 Normal 逐字比对，取相似度最高的字。
 *
 * 站点更换字体后 `fanqie.obfuscation` 会报错；届时重新生成此文件即可。
 */
export const FANQIE_FONT_ASSET_HASH = "{args.hash}";

export const FANQIE_FONT_MAP: Readonly<Record<string, string>> = {{
{body}
}};
'''
    args.out.write_text(source, encoding="utf-8")
    print(f"wrote {len(entries)} entries to {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
