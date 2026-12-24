"""Builds LastDeal Pixel: Jersey 10 plus every accented letter Vietnamese needs.

    python3 -m venv .venv && .venv/bin/pip install fonttools brotli
    .venv/bin/python tools/build-font.py

Jersey 10 (SIL Open Font License) has the right chunky look but no ơ, ư, hooks,
dots below or stacked accents. Its letters are drawn on a pixel grid, so this
reads them back as bitmaps, draws the missing marks and traces the result.
At 16px, one font pixel is exactly one CSS pixel.
"""

import unicodedata
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.pointInsidePen import PointInsidePen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "tools/fonts/Jersey10-Regular.ttf"
OUT = ROOT / "src/client/assets/fonts/LastDealPixel.woff2"
SOURCE_PIXEL = 75  # font units per pixel in Jersey 10
PIXEL = 64  # and in ours, so 16 pixels make one em of 1024
EM = 16 * PIXEL

Pixels = set[tuple[int, int]]  # (column, row), row 0 sits on the baseline


def art(top: int, *rows: str, left: int = 0) -> Pixels:
    """Pixels from a drawing. `top` is the row of the first line."""
    return {(left + x, top - y) for y, row in enumerate(rows) for x, c in enumerate(row) if c == "#"}


def shift(pixels: Pixels, dx: int, dy: int) -> Pixels:
    return {(x + dx, y + dy) for x, y in pixels}


# Marks for a lowercase letter seven pixels wide. Capitals sit two rows higher.
ACUTE = art(11, "....#", "...##", "..##.")
GRAVE = art(11, "..#..", "..##.", "...##")
HOOK = art(12, ".####", "...##", "..##.")
TILDE = art(12, "..#...", ".###.#", ".#.###", "....#.")
DOT = art(-2, "..##", "..##", left=1)

CIRCUMFLEX = art(11, "...#...", "..###..", ".##.##.")
BREVE = art(11, ".#...#.", ".#####.", "..###..")

# With a second mark on top, both are flattened so the letter stays readable.
LOW_CIRCUMFLEX = art(10, "..###..", ".##.##.")
LOW_BREVE = art(10, ".#...#.", "..###..")
OVER = {
    "\u0301": art(14, "....##.", "...##..", "...#..."),
    "\u0300": art(14, ".##....", "..##...", "...#..."),
    "\u0309": art(14, ".####..", "...##..", "..##..."),
    "\u0303": art(13, ".##..#.", ".#.###."),
}
TONES = {"\u0301": ACUTE, "\u0300": GRAVE, "\u0309": HOOK, "\u0303": TILDE}
SHAPES = {"\u0302": (CIRCUMFLEX, LOW_CIRCUMFLEX), "\u0306": (BREVE, LOW_BREVE)}
HORN = art(9, "..##", "..##", ".##.", left=5)

EXTRA = {
    "♠": (10, art(8, "....#....", "...###...", "..#####..", ".#######.", "#########", "#########", ".##.#.##.", "....#....", "...###...")),
    "♥": (10, art(8, ".##...##.", "####.####", "#########", "#########", ".#######.", "..#####..", "...###...", "....#....")),
    "♦": (8, art(8, "...#...", "..###..", ".#####.", "#######", "#######", ".#####.", "..###..", "...#...")),
    "♣": (10, art(8, "...###...", "...###...", "...###...", ".##.#.##.", "#########", "#########", ".##.#.##.", "....#....", "...###...")),
    "★": (12, art(9, ".....#.....", ".....#.....", "....###....", "###########", ".#########.", "..#######..", "...#####...", "..#######..", "..###.###..", ".##.....##.")),
    "→": (9, art(7, "....#...", "....##..", "#######.", "########", "#######.", "....##..", "....#...")),
    "←": (9, art(7, "...#....", "..##....", ".#######", "########", ".#######", "..##....", "...#....")),
}

VIETNAMESE = "aăâeêioôơuưy"
KEEP = [chr(c) for c in (*range(0x20, 0x7F), *range(0xA1, 0x100))] + list("ĐđĂă–—‘’“”•…−×÷")


class Source:
    def __init__(self, path: Path):
        self.font = TTFont(path)
        self.glyphs = self.font.getGlyphSet()
        self.cmap = self.font.getBestCmap()

    def read(self, char: str) -> tuple[int, Pixels]:
        glyph = self.glyphs[self.cmap[ord(char)]]
        width = round(glyph.width / SOURCE_PIXEL)
        pixels = set()
        for y in range(-5, 17):
            for x in range(-2, width + 2):
                pen = PointInsidePen(self.glyphs, ((x + 0.5) * SOURCE_PIXEL, (y + 0.5) * SOURCE_PIXEL))
                glyph.draw(pen)
                if pen.getResult():
                    pixels.add((x, y))
        return width, pixels


def compose(source: Source, char: str) -> tuple[int, Pixels]:
    """Any Vietnamese letter: base, then ^ or breve or horn, then the tone."""
    base, *marks = unicodedata.normalize("NFD", char)
    upper = base.isupper()
    lift = 2 if upper else 0
    width, pixels = source.read(base)
    tones = [m for m in marks if m in OVER]

    if base == "i" and tones:
        pixels = {(x, y) for x, y in pixels if y < 8}  # the accent replaces the dot
    if base in "iI" and tones and width < 6:
        room = 1 if tones[0] != "\u0303" else 2
        pixels, width = shift(pixels, room, 0), width + room + (1 if room == 2 else 0)

    letter = max(x for x, _ in pixels) + 1 + min(x for x, _ in pixels)
    middle = (letter - 7) // 2  # marks are drawn for a letter seven wide
    shape = next((m for m in marks if m in SHAPES), None)
    if shape:
        pixels |= shift(SHAPES[shape][1 if tones else 0], middle, lift)
    if "\u031b" in marks:
        pixels |= shift(HORN, letter - 7, lift)
        width += 2
    for tone in tones:
        pixels |= shift((OVER if shape else TONES)[tone], middle, lift)
    if "\u0323" in marks:
        # y has a tail in the way, so its dot goes beside it.
        pixels |= shift(DOT, middle + (3 if base == "y" else 0), 1 if base == "y" else 0)
    return width, pixels


def outline(pixels: Pixels) -> list[list[tuple[int, int]]]:
    """The outer edges of a set of pixels as closed loops, filled side on the right."""
    edges: dict[tuple[int, int], list[tuple[int, int]]] = {}
    for x, y in pixels:
        for (ax, ay), (bx, by), beside in (
            ((x, y), (x, y + 1), (x - 1, y)),
            ((x, y + 1), (x + 1, y + 1), (x, y + 1)),
            ((x + 1, y + 1), (x + 1, y), (x + 1, y)),
            ((x + 1, y), (x, y), (x, y - 1)),
        ):
            if beside not in pixels:
                edges.setdefault((ax, ay), []).append((bx, by))
    loops = []
    while edges:
        start = point = next(iter(edges))
        heading = None
        loop = []
        while True:
            options = edges[point]
            # Where two pixels touch at a corner, turn right to keep them separate shapes.
            options.sort(key=lambda q: 0 if heading and (q[0] - point[0], q[1] - point[1]) == (heading[1], -heading[0]) else 1)
            following = options.pop(0)
            if not options:
                del edges[point]
            step = (following[0] - point[0], following[1] - point[1])
            if step != heading:
                loop.append(point)
            heading, point = step, following
            if point == start:
                break
        loops.append(loop)
    return loops


def main() -> None:
    source = Source(SOURCE)
    letters = {c: source.read(c) for c in KEEP if ord(c) in source.cmap}
    for base in VIETNAMESE + VIETNAMESE.upper():
        for tone in ["", *TONES, "\u0323"]:
            char = unicodedata.normalize("NFC", unicodedata.normalize("NFD", base) + tone)
            assert len(char) == 1, char
            if char not in "aeiouyAEIOUY":
                letters[char] = compose(source, char)
    letters |= EXTRA

    names = {c: f"uni{ord(c):04X}" for c in letters}
    glyphs, metrics = {}, {}
    missing = art(9, "######", "#....#", "#....#", "#....#", "#....#", "#....#", "#....#", "#....#", "#....#", "######")
    for name, (width, pixels) in {".notdef": (7, missing), **{names[c]: v for c, v in letters.items()}}.items():
        pen = TTGlyphPen(None)
        for loop in outline(pixels):
            pen.moveTo((loop[0][0] * PIXEL, loop[0][1] * PIXEL))
            for x, y in loop[1:]:
                pen.lineTo((x * PIXEL, y * PIXEL))
            pen.closePath()
        glyphs[name] = pen.glyph()
        metrics[name] = (width * PIXEL, min((x for x, _ in pixels), default=0) * PIXEL)

    font = FontBuilder(EM, isTTF=True)
    font.setupGlyphOrder([".notdef", *names.values()])
    font.setupCharacterMap({ord(c): n for c, n in names.items()})
    font.setupGlyf(glyphs)
    font.setupHorizontalMetrics(metrics)
    font.setupHorizontalHeader(ascent=14 * PIXEL, descent=-4 * PIXEL)
    font.setupOS2(sTypoAscender=14 * PIXEL, sTypoDescender=-4 * PIXEL, usWinAscent=17 * PIXEL, usWinDescent=4 * PIXEL, sCapHeight=10 * PIXEL, sxHeight=8 * PIXEL)
    font.setupNameTable(
        {
            "copyright": "Copyright 2023 The Soft Type Project Authors (https://github.com/scfried/soft-type-jersey). Vietnamese letters added for LastDeal.",
            "familyName": "LastDeal Pixel",
            "styleName": "Regular",
            "fullName": "LastDeal Pixel",
            "psName": "LastDealPixel-Regular",
            "version": "Version 1.0",
            "licenseDescription": "This Font Software is licensed under the SIL Open Font License, Version 1.1.",
            "licenseInfoURL": "https://openfontlicense.org",
        }
    )
    font.setupPost()
    OUT.parent.mkdir(parents=True, exist_ok=True)
    font.font.flavor = "woff2"
    font.save(OUT)
    print(f"{OUT.relative_to(ROOT)}: {len(letters)} characters, {OUT.stat().st_size} bytes")


if __name__ == "__main__":
    main()
