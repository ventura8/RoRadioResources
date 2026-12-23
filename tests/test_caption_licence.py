# Copyright 2026 Sergiu Alexandrescu
"""The caption models served from here keep their licence beside them."""

import unittest
from pathlib import Path

CAPTIONS = Path(__file__).resolve().parents[1] / "captions"


class CaptionLicenceTest(unittest.TestCase):
    """CC BY 4.0 asks for the creator, a link, the change and the licence with every copy."""

    def test_every_model_is_credited(self) -> None:
        """Each model file is named in LICENSE.txt, which holds the whole licence."""
        licence = (CAPTIONS / "LICENSE.txt").read_text(encoding="utf-8")
        models = sorted(path.name for path in CAPTIONS.glob("*.onnx"))
        self.assertTrue(models)
        for name in models:
            self.assertIn(name, licence)
        self.assertIn("https://huggingface.co/nvidia/canary-1b-v2", licence)
        self.assertIn("Section 8 -- Interpretation", licence)


if __name__ == "__main__":
    unittest.main()
