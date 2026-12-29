# Copyright 2026 Sergiu Alexandrescu
"""Every file in RadioLogos decodes completely, as the format its name says (PNG or JPEG)."""

import unittest
from pathlib import Path

from PIL import Image

LOGOS = Path(__file__).resolve().parents[1] / "RadioLogos"
FORMATS = {".png": "PNG", ".jpg": "JPEG", ".jpeg": "JPEG"}


class LogoFilesTest(unittest.TestCase):
    """The logos the apps bundle and GitHub Pages serves are whole images: a magic number is not enough."""

    def test_every_logo_decodes_completely_as_its_extension_says(self) -> None:
        """A truncated or mislabelled file fails here, before an app shows a broken tile."""
        files = sorted(path for path in LOGOS.iterdir() if path.is_file())
        self.assertTrue(files, "RadioLogos is empty")
        for path in files:
            with self.subTest(logo=path.name), Image.open(path) as image:
                self.assertEqual(image.format, FORMATS.get(path.suffix.lower()), "the format the extension names")
                image.load()

    def test_banat_fm_keeps_a_margin_a_rounded_tile_cannot_cut(self) -> None:
        """Its lettering runs along the picture's bottom edge: the tile's rounded corner cut the S of SOUND."""
        with Image.open(LOGOS / "banat-fm.png") as image:
            left, top, right, bottom = image.convert("RGBA").getchannel("A").getbbox()
            margins = (left / image.width, top / image.height, 1 - right / image.width, 1 - bottom / image.height)
        # From 5 % on, the apps no longer take it for a picture that fills its square, trimmed and drawn to the edge.
        self.assertGreaterEqual(min(margins), 0.05)


if __name__ == "__main__":
    unittest.main()
