#!/usr/bin/env python3
"""Generate deterministic 1200x630 Open Graph preview PNG cards for Poliglotta.

Reads a JSON array on stdin:
  [{"path": "dist/og/home.png", "eyebrow": "...", "title": "...", "subtitle": "...", "accent": "#ffa588"}]
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

WIDTH = 1200
HEIGHT = 630

BG = (20, 28, 42)
CARD = (30, 44, 66)
BORDER = (50, 73, 105)
INK = (238, 241, 247)
MUTED = (185, 197, 217)
SUBTLE = (122, 138, 166)
DEFAULT_ACCENT = "#ffa588"

FONT_CANDIDATES_REG = [
    "/usr/share/fonts/Adwaita/AdwaitaSans-Regular.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/TTF/DejaVuSans.ttf",
    "/usr/share/fonts/TTF/Vera.ttf",
]
FONT_CANDIDATES_BOLD = [
    "/usr/share/fonts/Adwaita/AdwaitaMono-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/TTF/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/TTF/VeraBd.ttf",
    "/usr/share/fonts/Adwaita/AdwaitaSans-Regular.ttf",
]


def load_font(candidates: list[str], size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size=size)
            except OSError:
                continue
    return ImageFont.load_default()


def hex_to_rgb(value: str) -> tuple[int, int, int]:
    s = (value or DEFAULT_ACCENT).strip().lstrip("#")
    if len(s) == 3:
        s = "".join(ch * 2 for ch in s)
    if len(s) != 6:
        s = DEFAULT_ACCENT.lstrip("#")
    try:
        return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16))
    except ValueError:
        return (255, 165, 136)


def wrap_text(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.ImageFont, max_width: int, max_lines: int) -> list[str]:
    words = " ".join((text or "").split()).split(" ")
    if not words or words == [""]:
        return []
    lines: list[str] = []
    cur = words[0]
    for w in words[1:]:
        candidate = cur + " " + w
        bbox = draw.textbbox((0, 0), candidate, font=font)
        if bbox[2] - bbox[0] <= max_width:
            cur = candidate
        else:
            lines.append(cur)
            cur = w
            if len(lines) == max_lines - 1:
                break
    remaining_idx = len(" ".join(lines).split()) if lines else 0
    tail_words = words[remaining_idx:]
    tail = " ".join(tail_words)
    if len(lines) == max_lines - 1:
        while tail and draw.textbbox((0, 0), tail, font=font)[2] > max_width:
            if len(tail_words) <= 1:
                tail = tail[:-2].rstrip() + "…"
                break
            tail_words = tail_words[:-1]
            tail = " ".join(tail_words).rstrip() + "…"
    if tail:
        lines.append(tail)
    return lines[:max_lines]


def render_card(
    item: dict,
    font_eyebrow: ImageFont.ImageFont,
    font_title_lg: ImageFont.ImageFont,
    font_title_md: ImageFont.ImageFont,
    font_sub: ImageFont.ImageFont,
    font_brand: ImageFont.ImageFont,
    font_domain: ImageFont.ImageFont,
) -> None:
    out_path = Path(item["path"])
    out_path.parent.mkdir(parents=True, exist_ok=True)
    accent = hex_to_rgb(item.get("accent") or DEFAULT_ACCENT)

    img = Image.new("RGB", (WIDTH, HEIGHT), BG)
    draw = ImageDraw.Draw(img)

    pad = 44
    draw.rounded_rectangle(
        [pad, pad, WIDTH - pad, HEIGHT - pad],
        radius=28,
        fill=CARD,
        outline=BORDER,
        width=2,
    )
    # Top accent bar inside the framed card
    draw.rounded_rectangle(
        [pad + 48, pad + 44, pad + 148, pad + 52],
        radius=4,
        fill=accent,
    )

    eyebrow = " ".join(str(item.get("eyebrow") or "POLIGLOTTA").split()).upper()
    draw.text((pad + 48, pad + 76), eyebrow[:64], fill=accent, font=font_eyebrow)

    title = str(item.get("title") or "Poliglotta").strip()
    max_text_w = WIDTH - (pad + 48) * 2
    title_font = font_title_lg if len(title) <= 38 else font_title_md
    title_lines = wrap_text(draw, title, title_font, max_text_w, max_lines=3)
    line_h = 74 if title_font is font_title_lg else 62
    y = pad + 132
    for line in title_lines:
        draw.text((pad + 48, y), line, fill=INK, font=title_font)
        y += line_h

    subtitle = str(item.get("subtitle") or "").strip()
    if subtitle:
        sub_lines = wrap_text(draw, subtitle, font_sub, max_text_w, max_lines=2)
        sy = min(y + 18, HEIGHT - pad - 150)
        for line in sub_lines:
            draw.text((pad + 48, sy), line, fill=MUTED, font=font_sub)
            sy += 38

    # Subtle bottom-right brand watermark
    brand_text = "¶oliglotta"
    domain_text = "poliglotta.org"
    b_box = draw.textbbox((0, 0), brand_text, font=font_brand)
    d_box = draw.textbbox((0, 0), domain_text, font=font_domain)
    b_w = b_box[2] - b_box[0]
    d_w = d_box[2] - d_box[0]
    draw.text((WIDTH - pad - 48 - b_w, HEIGHT - pad - 92), brand_text, fill=INK, font=font_brand)
    draw.text((WIDTH - pad - 48 - d_w, HEIGHT - pad - 48), domain_text, fill=SUBTLE, font=font_domain)

    # Bottom-left subtle descriptor
    draw.text((pad + 48, HEIGHT - pad - 56), "Open source · Free · CEFR", fill=SUBTLE, font=font_domain)

    # Save deterministically as quantized PNG (fast + small)
    quant = img.quantize(colors=64, method=Image.Quantize.MEDIANCUT)
    tmp = out_path.with_name(f"{out_path.name}.{os.getpid()}.tmp")
    quant.save(tmp, format="PNG", optimize=True)
    os.replace(tmp, out_path)


def main() -> int:
    raw = sys.stdin.read()
    items = json.loads(raw) if raw.strip() else []
    if not isinstance(items, list):
        raise ValueError("Expected JSON list of OG card descriptors")
    font_eyebrow = load_font(FONT_CANDIDATES_BOLD, 24)
    font_title_lg = load_font(FONT_CANDIDATES_BOLD, 56)
    font_title_md = load_font(FONT_CANDIDATES_BOLD, 46)
    font_sub = load_font(FONT_CANDIDATES_REG, 28)
    font_brand = load_font(FONT_CANDIDATES_BOLD, 34)
    font_domain = load_font(FONT_CANDIDATES_REG, 20)
    for item in items:
        render_card(item, font_eyebrow, font_title_lg, font_title_md, font_sub, font_brand, font_domain)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
