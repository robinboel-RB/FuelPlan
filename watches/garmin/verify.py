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
    require(app.get("id") == "2269f79434754509ae2a666dc52dc4c8",
            "Data field ID must match the sender and importer")
    products = [node.get("id") for node in app.findall("iq:products/iq:product", NS)]
    require(tuple(products) == MODELS, "Unexpected device matrix")
    permissions = [node.get("id") for node in app.findall("iq:permissions/*", NS)]
    # Like the SDK's SimpleDataField sample, the field needs DataFieldAlert
    # to make the opt-in switch and full-screen notifications available.
    require(permissions == ["DataFieldAlert", "FitContributor", "Communications"],
            "Expected alert, summary and phone permissions")
    resources = ET.parse(ROOT / "resources/resources.xml")
    strings = {item.get("id") for item in resources.findall("string") if item.text}
    require(app.get("name") == "@Strings.AppName" and "AppName" in strings, "Missing app name")
    icon = resources.find("bitmap[@id='Icon']")
    require(icon is not None and app.get("launcherIcon") == "@Drawables.Icon", "Missing launcher icon")
    ET.parse(ROOT / "resources" / icon.attrib["filename"])
    require(app.get("minApiLevel") == "3.2.0", "DataFieldAlert requires API 3.2.0")
    for name in ("PlanCode", "BikeCode"):
        prop = resources.find(f"properties/property[@id='{name}']")
        require(prop is not None and prop.get("type") == "number" and prop.text == "0",
                f"{name} must be off after a fresh install")
        field = resources.find(f"settings/setting[@propertyKey='@Properties.{name}']")
        require(field is not None and field.attrib["title"] in {"@Strings." + s for s in strings},
                f"Missing plan setting {name}")
        cfg = field.find("settingConfig")
        require(cfg is not None and cfg.get("min") == "0" and cfg.get("max") == "144024396",
                "Unexpected plan code range")
    metrics = resources.findall("fitContributions/fitField")
    require([m.get("id") for m in metrics] == ["0", "1"] and
            all(m.get("displayInActivitySummary") == "true" and
                all(m.get(key) in {"@Strings." + s for s in strings} for key in ("dataLabel", "unitLabel"))
                for m in metrics), "Invalid FIT session field definitions")
    source = (ROOT / "source/FuelPlanApp.mc").read_text()
    require("function getSettingsView()" in source and "new PlanSettings()" in source,
            "Missing on-watch settings")
    require('createField("fuelplan_code", 0, FitContributor.DATA_TYPE_UINT32' in source and
            'createField("fuelplan_alerts", 1, FitContributor.DATA_TYPE_UINT16' in source and
            ':units => "FP1F"' in source and ':units => "keer"' in source and
            'FitContributor.MESG_TYPE_SESSION' in source, "FIT session contract changed")
    require("extends WatchUi.DataFieldAlert" in source and "showAlert(new PlanAlert(" in source,
            "Missing full-screen notification")
    require(f"class {app.attrib['entry']} extends Application.AppBase" in source, "Unknown entry point")
    require("class FuelPlanField extends WatchUi.DataField " in source and
            "getObscurityFlags()" in source and "getBackgroundColor()" in source,
            "Missing field layout or background handling")
    tests = (ROOT / "source/Tests.mc").read_text() + (ROOT / "source/SettingsTests.mc").read_text()
    names = re.findall(r"\(:test\)\s+function\s+(\w+)\(", tests)
    for event in ("Start", "Resume", "Pause", "Stop", "Reset"):
        require(f"function onTimer{event}()" in source, f"Missing timer callback {event}")
    require({"boundaries", "inactive", "hydration", "notificationTest", "nextAction", "watchStartAndStop",
             "staleOrInterruptedAlert", "fieldReload", "sportSelection", "boundedRetry",
             "strictPlanEntry", "activitySnapshot", "delayedOrAmbiguous", "legacyReceipt",
             "onDevicePreview", "packetValidation", "phoneReview"}.issubset(names),
            "Missing device tests")
    if shutil.which("node"):
        subprocess.run(["node", str(ROOT / "model-test.mjs")], cwd=ROOT, timeout=30, check=True)
        subprocess.run(["node", str(ROOT / "layout-test.mjs")], cwd=ROOT, timeout=30, check=True)
    else:
        print("Timer model skipped (requires Node.js 20+).", flush=True)
    print("XML, resource references and device matrix OK (not a native build).", flush=True)
    return names


def checked_code(raw):
    if raw in ("0", "1"):
        return raw
    if not re.fullmatch(r"[1-9][0-9]{5,8}", raw):
        raise argparse.ArgumentTypeError("Use the numeric plan code from FuelPlan")
    value, check = divmod(int(raw), 100)
    duration, digits = divmod(value, 1000)
    food, rest = divmod(digits, 100)
    drink, amount = divmod(rest, 10)
    if (value % 97 != check or duration > 1440 or food > 2 or (duration <= 75 and food) or
            drink > 4 or amount > 3 or (0, 100, 150, 200)[amount] > (0, 15, 20, 30, 60)[drink] * 10):
        raise argparse.ArgumentTypeError("Invalid FuelPlan code or unsupported schedule")
    return raw


def private_copy(temp, codes):
    # Sideloaded fields may not expose Garmin Connect settings. Package only
    # the explicitly selected defaults without editing the shared source.
    root = Path(temp) / "personal"
    root.mkdir()
    for folder in ("resources", "source", "shared"):
        shutil.copytree(ROOT / folder, root / folder)
    for name in ("manifest.xml", "monkey.jungle"):
        shutil.copy(ROOT / name, root / name)
    path = root / "resources/resources.xml"
    doc = ET.parse(path)
    for name, value in codes.items():
        doc.find(f"properties/property[@id='{name}']").text = value
    doc.write(path, encoding="utf-8")
    return root


def simulator_passed(output, names):
    # SDK 9 uses passed/failed/errors. Older SDKs only list failures/errors.
    # Require the exact test set in the results table, never names echoed
    # while loading tests or the summary of an unrelated project.
    rows = re.findall(r"^(\w+)[ \t]+PASS[ \t]*$", output, re.MULTILINE)
    summaries = re.findall(
        r"^PASSED\s*\((?:passed=(\d+),\s*failed=0|failures=0),\s*errors=0\)[ \t]*$",
        output, re.MULTILINE)
    return (bool(names) and sorted(rows) == sorted(names) and
            len(summaries) == 1 and summaries[0] in ("", str(len(names))) and
            re.findall(r"^Ran (\d+) tests?[ \t]*$", output, re.MULTILINE) == [str(len(names))])


def run_native(mode, names, devices, codes, project=ROOT, prefix="FuelPlan"):
    require(not codes or project == ROOT, 'Personal defaults only apply to the data field')
    commands = ["monkeyc"] + (["monkeydo", "connectiq"] if mode == "test" else [])
    missing = [c for c in commands if not shutil.which(c)]
    key = Path(os.environ.get("GARMIN_KEY", "")).expanduser().resolve()
    if not key.is_file() or ROOT in key.parents:
        missing.append("GARMIN_KEY (external developer DER file)")
    require(not missing, "Missing " + ", ".join(missing) +
            ". Install Garmin Connect IQ SDK Manager, sign in, install device profiles and add the SDK bin directory to PATH.")
    output = project / "bin"
    output.mkdir(exist_ok=True)
    for device in devices:
        # Never pass off an old binary as the result of a failed compilation.
        with tempfile.TemporaryDirectory(dir=output) as temp:
            root = private_copy(temp, codes) if codes else project
            suffix = "-personal" if codes else "-test" if mode == "test" else ""
            filename = prefix + "-" + device + suffix + ".prg"
            prg = Path(temp) / filename
            command = ["monkeyc", "-f", "monkey.jungle", "-d", device, "-y", str(key), "-o", str(prg)]
            command.append("--unit-test" if mode == "test" else "-r")
            subprocess.run(command, cwd=root, timeout=180, check=True)
            require(prg.is_file() and prg.stat().st_size > 0, "Empty compiler output")
            if mode == "test":
                # Launch connectiq once before calling this command on a graphical host.
                result = subprocess.run(["monkeydo", str(prg), device, "-t"], cwd=project,
                                        timeout=120, text=True, stdout=subprocess.PIPE,
                                        stderr=subprocess.STDOUT)
                print(result.stdout)
                # On Linux monkeydo 9.3.1 can exit 1 even after the complete
                # all-PASS table. Keep the exception specific to this SDK and
                # reject partial runs, exceptions and any nonzero test count.
                rc_ok = result.returncode == 0
                if result.returncode == 1 and sys.platform.startswith("linux"):
                    version = subprocess.check_output(["monkeyc", "-v"], text=True, timeout=30)
                    if re.search(r"Compiler version: 9\.3\.1\b", version):
                        print("monkeydo exited 1 on Linux SDK 9.3.1, checking the complete result table.")
                        rc_ok = not re.search(r"^\s*(?:FAILED|ERROR|Error:|Exception|Stack Trace)", result.stdout, re.M)
                require(rc_ok and simulator_passed(result.stdout, names),
                        f"Simulator did not confirm every test for {device} (exit {result.returncode})")
            prg.replace(output / filename)
            print(device, mode, "OK:", filename)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=("check", "build", "test"))
    parser.add_argument("--device", choices=MODELS)
    parser.add_argument("--run-code", type=checked_code, help="Private sideload build only")
    parser.add_argument("--bike-code", type=checked_code, help="Private sideload build only")
    args = parser.parse_args()
    codes = {name: value for name, value in (("PlanCode", args.run_code), ("BikeCode", args.bike_code))
             if value is not None}
    if codes and (args.mode != "build" or not args.device):
        parser.error("Personal codes require build and --device")
    names = validate_sources()
    if args.mode != "check":
        run_native(args.mode, names, [args.device] if args.device else MODELS, codes)


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, subprocess.SubprocessError, ET.ParseError) as error:
        print("Garmin verification failed:", error, file=sys.stderr)
        sys.exit(1)
