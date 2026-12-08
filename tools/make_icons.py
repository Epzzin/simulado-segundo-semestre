#!/usr/bin/env python3
"""Gera ícones PWA (assets/icons) e ícones Android (resources/android).

Uso: python3 tools/make_icons.py
Dependência: Pillow  (pkg install python-pillow | pip install pillow)
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT_WEB = ROOT / "assets" / "icons"
OUT_ANDROID = ROOT / "resources" / "android"

C0 = (0x00, 0x66, 0xCC)  # #0066cc
C1 = (0x00, 0x44, 0x99)  # #004499

WEB_SIZES = [72, 96, 128, 144, 152, 192, 384, 512]

# densidade -> (ícone legado dp, foreground adaptativo dp)
ANDROID_SIZES = {
    "mdpi": (48, 108),
    "hdpi": (72, 162),
    "xhdpi": (96, 216),
    "xxhdpi": (144, 324),
    "xxxhdpi": (192, 432),
}

FONT_CANDIDATES_BOLD = [
    "/data/data/com.termux/files/usr/share/fonts/TTF/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf",
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
]
FONT_CANDIDATES_REG = [
    "/data/data/com.termux/files/usr/share/fonts/TTF/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/dejavu/DejaVuSans.ttf",
    "/System/Library/Fonts/Supplemental/Arial.ttf",
]


def find_font(candidates: list[str]) -> str:
    for path in candidates:
        if Path(path).exists():
            return path
    raise SystemExit(
        "Fonte TTF não encontrada. Instale DejaVu Sans "
        "(apt install fonts-dejavu-core / pkg install fontconfig) ou edite "
        "FONT_CANDIDATES_* em tools/make_icons.py"
    )


def gradient(size: int) -> Image.Image:
    """Gradiente diagonal suave (#0066cc -> #004499)."""
    small = Image.new("RGB", (64, 64))
    px = small.load()
    for y in range(64):
        for x in range(64):
            t = (x + y) / 126.0
            px[x, y] = tuple(round(a + (b - a) * t) for a, b in zip(C0, C1))
    return small.resize((size, size), Image.BICUBIC).convert("RGBA")


def mark_layer(size: int, scale: float = 1.0) -> Image.Image:
    """Camada transparente com "2º" + "Semestre" desenhados."""
    layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)

    big = ImageFont.truetype(find_font(FONT_CANDIDATES_BOLD), int(size * 0.40 * scale))
    small = ImageFont.truetype(find_font(FONT_CANDIDATES_REG), int(size * 0.115 * scale))

    draw.text((size * 0.5, size * 0.42), "2º", font=big, fill=(255, 255, 255, 255), anchor="mm")
    draw.text(
        (size * 0.5, size * 0.68),
        "Semestre",
        font=small,
        fill=(255, 255, 255, 235),
        anchor="mm",
    )
    return layer


def rounded_mask(size: int, radius_ratio: float = 0.1875) -> Image.Image:
    mask = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(mask)
    r = int(size * radius_ratio)
    d.rounded_rectangle([0, 0, size - 1, size - 1], radius=r, fill=255)
    return mask


def square_icon(size: int) -> Image.Image:
    """Ícone full-bleed (maskable/any): fundo ocupa todo o quadrado."""
    img = gradient(size)
    img.alpha_composite(mark_layer(size, scale=0.92))
    return img


def rounded_icon(size: int) -> Image.Image:
    """Ícone com cantos arredondados (launcher legado do Android)."""
    img = square_icon(size)
    img.putalpha(rounded_mask(size))
    return img


def adaptive_foreground(size: int) -> Image.Image:
    """Foreground do ícone adaptativo: só a marca, na zona segura (66/108)."""
    layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    inner = int(size * 0.61)
    mark = mark_layer(inner, scale=1.0)
    offset = (size - inner) // 2
    layer.alpha_composite(mark, (offset, offset))
    return layer


def main() -> None:
    OUT_WEB.mkdir(parents=True, exist_ok=True)

    master = square_icon(1024)
    master_rounded = rounded_icon(1024)

    for size in WEB_SIZES:
        master.resize((size, size), Image.LANCZOS).save(OUT_WEB / f"icon-{size}.png", optimize=True)
        print(f"web   icon-{size}.png")

    # favicon / apple touch
    master.resize((180, 180), Image.LANCZOS).save(OUT_WEB / "apple-touch-icon.png", optimize=True)
    master.resize((32, 32), Image.LANCZOS).save(OUT_WEB / "favicon-32.png", optimize=True)
    print("web   apple-touch-icon.png, favicon-32.png")

    for density, (legacy, fg) in ANDROID_SIZES.items():
        out = OUT_ANDROID / f"mipmap-{density}"
        out.mkdir(parents=True, exist_ok=True)
        master_rounded.resize((legacy, legacy), Image.LANCZOS).save(out / "ic_launcher.png", optimize=True)
        master_rounded.resize((legacy, legacy), Image.LANCZOS).save(out / "ic_launcher_round.png", optimize=True)
        adaptive_foreground(fg).save(out / "ic_launcher_foreground.png", optimize=True)
        print(f"android mipmap-{density}: {legacy}px legacy + {fg}px foreground")

    # logo do splash (marca transparente, usada sobre fundo azul)
    splash_dir = OUT_ANDROID / "drawable-nodpi"
    splash_dir.mkdir(parents=True, exist_ok=True)
    mark_layer(1024).save(splash_dir / "splash_logo.png", optimize=True)
    print("android drawable-nodpi/splash_logo.png")

    print("\nOK. Ícones gerados.")


if __name__ == "__main__":
    main()
