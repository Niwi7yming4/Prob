"""Build pilot JPEGs from the attributed SolDef_AI archive (GPL-3.0).
Run from this directory: python prepare_images.py path/to/archive.zip
Requires Pillow. The source names and hashes are listed in image-source.csv.
"""
import argparse
import csv
import hashlib
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile

from PIL import Image

ROOT = Path(__file__).resolve().parent


def channel_lut(ev):
    values = []
    for channel in range(256):
        srgb = channel / 255
        linear = srgb / 12.92 if srgb <= 0.04045 else ((srgb + 0.055) / 1.055) ** 2.4
        scaled = min(1, linear * (2 ** ev))
        encoded = 12.92 * scaled if scaled <= 0.0031308 else 1.055 * scaled ** (1 / 2.4) - 0.055
        values.append(round(encoded * 255))
    return values * 3


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    args = parser.parse_args()
    modes = (("bright", 0), ("dim40", -4), ("dim35", -3.5))
    with ZipFile(args.archive) as archive, (ROOT / "image-source.csv").open(encoding="utf-8-sig") as manifest:
        for row in csv.DictReader(manifest):
            source = archive.read(row["original_path"])
            if hashlib.sha256(source).hexdigest() != row["sha256"]:
                raise ValueError(f"Unexpected source file: {row['original_path']}")
            image = Image.open(BytesIO(source)).convert("RGB").resize((1280, 720), Image.Resampling.LANCZOS)
            bright_ev = float(row["bright_ev"])
            for key, relative_ev in modes:
                target = ROOT / row[key]
                target.parent.mkdir(parents=True, exist_ok=True)
                image.point(channel_lut(bright_ev + relative_ev)).save(target, quality=95, subsampling=0, optimize=True)


if __name__ == "__main__":
    main()
