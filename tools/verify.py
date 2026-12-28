"""Run offline release checks. No optional Python packages required."""
from pathlib import Path
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
artifacts = ["SupplyTwin.html", "docs/benchmark.csv", "docs/joint.csv", "docs/sharing.csv", "docs/example.csv",
             "docs/SupplyTwin-fair-comparison.csv", "docs/SupplyTwin-sensitivity.csv"]
original = {file: (root / file).read_bytes() for file in artifacts}
for step in ["node --test", "node tools/report.js", "tools/audit.py",
             "node tools/joint-report.js", "tools/check_joint.py",
             "tools/verify_sharing.py", "tools/compare_sharing.py", "tools/test_inventory.py", "tools/bundle.py"]:
    cmd = step.split() if step.startswith("node ") else [sys.executable, step]
    subprocess.run(cmd, check=True, cwd=root)
changed = [name for name, content in original.items() if (root / name).read_bytes() != content]
if changed:
    raise SystemExit(f"Generated files differed from checkout: {changed}")
print("All release artifacts reproduced byte for byte.")
