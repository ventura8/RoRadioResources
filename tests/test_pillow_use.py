# Copyright 2026 Sergiu Alexandrescu
"""Nothing here uses Pillow's ImageMath.

Dependabot alert 5 is a flaw in PIL.ImageMath of every Pillow up to 13.0.0, and no fixed version existed on
2026-12-27. The scripts never call it, so the flaw cannot be reached; this test keeps that true. It can go once
scripts/ci/requirements.txt pins a fixed version.
"""

import ast
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODULE = "ImageMath"


def uses_image_math(source: str) -> bool:
    """Return whether Python code imports ImageMath or reaches it as an attribute."""
    for node in ast.walk(ast.parse(source)):
        if isinstance(node, ast.Attribute) and node.attr == MODULE:
            return True
        if isinstance(node, ast.ImportFrom) and MODULE in (node.module or "").split("."):
            return True
        if isinstance(node, ast.Import | ast.ImportFrom) and any(MODULE in n.name.split(".") for n in node.names):
            return True
    return False


class PillowUseTest(unittest.TestCase):
    """The vulnerable part of Pillow stays unused."""

    def test_the_check_sees_every_form(self) -> None:
        """Each way to reach the module is found, and other Pillow code is not."""
        for source in (
            "from PIL import ImageMath",
            "import PIL.ImageMath",
            "from PIL.ImageMath import lambda_eval",
            "import PIL\nPIL.ImageMath.lambda_eval",
        ):
            self.assertTrue(uses_image_math(source), source)
        self.assertFalse(uses_image_math("from PIL import Image\nImage.new"))

    def test_no_script_uses_image_math(self) -> None:
        """No Python file of the scripts or the tests uses it."""
        files = [path for folder in ("scripts", "tests") for path in (ROOT / folder).rglob("*.py")]
        files = [path for path in files if "node_modules" not in path.parts]
        self.assertGreater(len(files), 1)
        for path in files:
            self.assertFalse(uses_image_math(path.read_text(encoding="utf-8")), str(path))


if __name__ == "__main__":
    unittest.main()
