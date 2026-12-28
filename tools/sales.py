"""Rebuild the public aggregate from the UCI ZIP. No customer fields retained."""
from collections import Counter
from datetime import date, timedelta
from io import BytesIO
from pathlib import Path
import sys, zipfile, json
from openpyxl import load_workbook

with zipfile.ZipFile(sys.argv[1]) as archive:
    sheet = load_workbook(BytesIO(archive.read("Online Retail.xlsx")), read_only=True).active
groups = {"sales": "JUMBO BAG ", "lunch": "LUNCH BAG ",
          "regency": "REGENCY ", "pack": "PACK OF 72 "}
counts = {name: Counter() for name in groups}
for invoice, sku, desc, qty, stamp, price, *_ in sheet.iter_rows(min_row=2, values_only=True):
    if (qty > 0 and price > 0
            and not str(invoice).startswith("C")):
        label = str(desc).strip()
        for name, prefix in groups.items():
            if label.startswith(prefix):
                counts[name][stamp.date()] += qty
start = date(2010, 12, 6)
for name, daily in counts.items():
    values = [daily[start + timedelta(days=i)] for i in range(52 * 7)]
    Path(f"data/{name}.js").write_text(f"const {name} = " + json.dumps(values) + ";\n")
