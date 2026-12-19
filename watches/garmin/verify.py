"""Validate project resources, then optionally build and test using Garmin's installed SDK."""
import argparse
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parent
MODELS = ("fr255", "fr265", "fr965")
NS = {"iq": "http://www.garmin.com/xml/connectiq"}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def validate_sources():
    manifest = ET.parse(ROOT / "manifest.xml")
    app = manifest.find("iq:application", NS)
    require(app is not None and app.get("type") == "datafield", "Expected Connect IQ data field")
    products = [node.get("id") for node in app.findall("iq:products/iq:product", NS)]
    require(tuple(products) == MODELS, "Unexpected device matrix")
    require(not app.findall("iq:permissions/*", NS), "Review new permissions")
    resources = ET.parse(ROOT / "resources/resources.xml")
    strings = {item.get("id") for item in resources.findall("string") if item.text}
    require(app.get("name") == "@Strings.AppName" and "AppName" in strings, "Missing app name")
    icon = resources.find("bitmap[@id='Icon']")
    require(icon is not None and app.get("launcherIcon") == "@Drawables.Icon", "Missing launcher icon")
    ET.parse(ROOT / "resources" / icon.attrib["filename"])
    require(app.get("minApiLevel") == "3.2.0", "DataFieldAlert requires API 3.2.0")
    prop = resources.find("properties/property[@id='PlanCode']")
    require(prop is not None and prop.get("type") == "number" and prop.text == "0",
            "The field must be off after a fresh install")
    field = resources.find("settings/setting[@propertyKey='@Properties.PlanCode']")
    require(field is not None and field.attrib["title"] in {"@Strings." + s for s in strings},
            "Missing plan settings")
    cfg = field.find("settingConfig")
    require(cfg is not None and cfg.get("min") == "0" and cfg.get("max") == "144024396",
            "Unexpected plan code range")
    source = (ROOT / "source/FuelPlanApp.mc").read_text()
    require(f"class {app.attrib['entry']} extends Application.AppBase" in source, "Unknown entry point")
    tests = (ROOT / "source/Tests.mc").read_text()
    names = re.findall(r"\(:test\)\s+function\s+(\w+)\(", tests)
    require({"boundaries", "inactive", "hydration", "rehearsal"}.issubset(names), "Missing device tests")
    print("XML, resource references and device matrix OK (not a native build).", flush=True)
    return names


def run_native(mode, names, devices):
    commands = ["monkeyc"] + (["monkeydo", "connectiq"] if mode == "test" else [])
    missing = [c for c in commands if not shutil.which(c)]
    key = Path(os.environ.get("GARMIN_KEY", "")).expanduser().resolve()
    if not key.is_file() or ROOT in key.parents:
        missing.append("GARMIN_KEY (external developer DER file)")
    require(not missing, "Missing " + ", ".join(missing) +
            ". Install Garmin Connect IQ SDK Manager, sign in, install device profiles and add the SDK bin directory to PATH.")
    output = ROOT / "bin"
    output.mkdir(exist_ok=True)
    for device in devices:
        # Never pass off an old binary as the result of a failed compilation.
        with tempfile.TemporaryDirectory(dir=output) as temp:
            filename = "FuelPlan-" + device + ("-test" if mode == "test" else "") + ".prg"
            prg = Path(temp) / filename
            command = ["monkeyc", "-f", "monkey.jungle", "-d", device, "-y", str(key), "-o", str(prg)]
            if mode == "test":
                command.append("--unit-test")
            subprocess.run(command, cwd=ROOT, timeout=180, check=True)
            require(prg.is_file() and prg.stat().st_size > 0, "Empty compiler output")
            if mode == "test":
                # Launch connectiq once before calling this command on a graphical host.
                result = subprocess.run(["monkeydo", str(prg), device, "-t"], cwd=ROOT,
                                        timeout=120, text=True, stdout=subprocess.PIPE,
                                        stderr=subprocess.STDOUT)
                print(result.stdout)
                require(result.returncode == 0 and
                        re.search(r"PASSED\s*\(failures=0,\s*errors=0\)", result.stdout) and
                        all(re.search(rf"\b{re.escape(n)}\b", result.stdout) for n in names),
                        "Simulator did not confirm every test for " + device)
            prg.replace(output / filename)
            print(device, mode, "OK:", filename)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=("check", "build", "test"))
    parser.add_argument("--device", choices=MODELS)
    args = parser.parse_args()
    names = validate_sources()
    if args.mode != "check":
        run_native(args.mode, names, [args.device] if args.device else MODELS)


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, subprocess.SubprocessError, ET.ParseError) as error:
        print("Garmin verification failed:", error, file=sys.stderr)
        sys.exit(1)
