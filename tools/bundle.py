"""Inline the same scripts in the same order used by the source entry point."""
from pathlib import Path
import re

root = Path(__file__).resolve().parents[1]
html = (root / "index.html").read_text(encoding="utf-8")
html = html.replace('<link rel="stylesheet" href="style.css">',
                    '<style>' + (root / 'style.css').read_text(encoding="utf-8") + '</style>')
def inline(match):
    code = (root / match.group(1)).read_text(encoding="utf-8")
    if "</script" in code.lower():
        raise ValueError(f"Unsafe inline script boundary in {match.group(1)}")
    return "<script>" + code + "</script>"

html = re.sub(r'<script src="([a-zA-Z/]+\.js)"></script>', inline, html)
if '<script src' in html or 'rel="stylesheet"' in html:
    raise ValueError("Unbundled resources")
(root / "SupplyTwin.html").write_text(html, encoding="utf-8", newline="\n")
