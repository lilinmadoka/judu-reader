"""Create redistributable paper ornaments and a foliage atlas for the public edition."""

from math import cos, pi, sin
from pathlib import Path
from random import Random

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]


def paper():
    size = (960, 640)
    rng = Random(148)
    grain = Image.frombytes("L", size, bytes(max(0, min(255, round(rng.gauss(128, 11))))
                                            for _ in range(size[0] * size[1])))
    colour = grain.point([max(0, min(255, 248 + (value - 128) // 8)) for value in range(256)])
    sheet = Image.merge("RGB", (colour, colour.point(lambda value: value - 8), colour.point(lambda value: value - 19)))
    draw = ImageDraw.Draw(sheet)
    for _ in range(1400):
        x, y = rng.randrange(size[0]), rng.randrange(size[1])
        draw.line((x, y, x + rng.randrange(1, 9), y + rng.randrange(-3, 4)), fill=(240, 231, 214))
    sheet.save(ROOT / "prototype-book-paper.jpg", quality=86)


def watermark(name, leaves, ink):
    stamp = Image.new("RGB", (320, 320), "#fbf8eb")
    draw = ImageDraw.Draw(stamp)
    for index in range(leaves):
        angle = index * 2 * pi / leaves
        points = [(160, 160),
                  (160 + 51*cos(angle-.37), 160 + 51*sin(angle-.37)),
                  (160 + 116*cos(angle), 160 + 116*sin(angle)),
                  (160 + 51*cos(angle+.37), 160 + 51*sin(angle+.37)),
                  (160, 160)]
        draw.line(points, fill=ink, width=3)
    draw.ellipse((27, 27, 293, 293), outline=ink, width=2)
    draw.ellipse((42, 42, 278, 278), outline=ink, width=1)
    stamp.save(ROOT / ("prototype-book-watermarks-" + name + ".jpg"), quality=89)


def foliage():
    atlas = Image.new("RGBA", (512, 512))
    draw = ImageDraw.Draw(atlas)
    for tile, (ink, stem) in enumerate([("#8b9e67","#5e6b3d"),("#789762","#4d6033"),
                                        ("#78957d","#415b4d"),("#7b9a68","#516842")]):
        ox, oy = tile % 2 * 256, tile // 2 * 256
        outline = [(ox+15, oy+135)]
        for i in range(61):
            x = i/60
            taper = sin(x*pi)**.82
            reach = (79 if tile!=2 else 33)*taper*(.9+.1*cos(i*pi))
            outline.append((ox+12+231*x,oy+135-reach))
        for i in reversed(range(61)):
            x = i/60
            taper = sin(x*pi)**.82
            reach = (70 if tile!=2 else 29)*taper*(.92+.08*cos(i*pi))
            outline.append((ox+12+231*x,oy+135+reach))
        draw.polygon(outline, fill=ink)
        draw.line((ox+7,oy+135,ox+243,oy+135),fill=stem,width=3)
        for i in range(5):
            x = ox+48+i*27
            spread = 18 if tile==2 else 38
            draw.line((x,oy+135,x+31,oy+135-spread),fill=stem,width=1)
            draw.line((x,oy+135,x+33,oy+135+spread),fill=stem,width=1)
    atlas.filter(ImageFilter.GaussianBlur(.65)).save(ROOT / "prototype-relax-foliage.webp", quality=88)


if __name__ == "__main__":
    paper()
    watermark("a", 6, "#aa887d")
    watermark("b", 8, "#918c9e")
    watermark("c", 5, "#918c77")
    foliage()
