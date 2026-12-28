"""Build the portable source tree from a clean Git index, including dotfiles."""
from pathlib import Path
import subprocess
import sys
import zipfile

root = Path(__file__).resolve().parents[1]
output = Path(sys.argv[1]).resolve()
subprocess.run([sys.executable, "tools/verify.py"], cwd=root, check=True)
subprocess.run(["git", "diff", "--exit-code", "--quiet"], cwd=root, check=True)
files = subprocess.check_output(["git","ls-files","-z"],cwd=root).decode().split("\0")
if 'SupplyTwin.html' not in files:
    raise SystemExit("Run in a tracked project checkout.")
with zipfile.ZipFile(output, "x") as archive:
    for name in sorted(filter(None, files)):
        f = root / name
        if not f.is_file() or f.is_symlink() or f.resolve().parent!=f.parent:
            raise ValueError(f"Expected regular file {name}")
        member = zipfile.ZipInfo("SupplyTwin/"+name)
        member.external_attr = 0o100644 << 16
        archive.writestr(member, f.read_bytes(), compress_type=zipfile.ZIP_DEFLATED)
