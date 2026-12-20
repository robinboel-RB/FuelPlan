"""Run a synthetic, GPS-free Solo flow on a running Connect IQ simulator."""
import argparse
import os
from pathlib import Path
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--device", choices=("fr255", "fr265", "fr965"), default="fr265")
device = parser.parse_args().device
key = Path(os.environ["GARMIN_KEY"]).expanduser().resolve()
if not key.is_file() or ROOT.parent in key.parents:
    parser.error("Use an external developer key")
# Never change the app UUID (the dashboard checks it) or build a disposable
# activity generator in the distribution directory.
with tempfile.TemporaryDirectory() as output:
    tmp = Path(output)
    manifest = (ROOT / "manifest.xml").read_text()
    (tmp / "manifest.xml").write_text(manifest.replace('entry="FuelPlanSoloApp"', 'entry="SmokeApp"'))
    (tmp / "monkey.jungle").write_text(
        "project.manifest = manifest.xml\n"
        f"base.sourcePath = {ROOT}/source;{ROOT.parent}/shared;{ROOT}/simulator\n"
        f"base.resourcePath = {ROOT}/resources\n"
    )
    prg = str(tmp / "Smoke.prg")
    subprocess.run(["monkeyc", "-f", "monkey.jungle", "-d", device, "-y", str(key), "-o", prg],
                   cwd=tmp, check=True, timeout=180)
    result = subprocess.run(["monkeydo", prg, device], cwd=tmp, text=True,
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=60)
    print(result.stdout)
    if result.returncode or "SOLO SMOKE SAVED 12022239 0 15 150 1" not in result.stdout:
        raise SystemExit("Solo did not confirm the requested save")
    print("Inspect the new simulator ACTIVITY file separately with the FuelPlan FIT importer.")
