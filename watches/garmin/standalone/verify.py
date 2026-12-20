"""Check Solo's offline contract and optionally use Garmin's compiler or simulator."""
import argparse
from pathlib import Path
import re
import subprocess
import sys
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent))
from verify import MODELS, NS, require, run_native


def check():
    app = ET.parse(ROOT / "manifest.xml").find("iq:application", NS)
    require(app is not None and app.get("type") == "watch-app" and
            app.get("id") == "add6facd0cde40a6871beb9642604cba", "Unexpected Solo identity")
    require(tuple(p.get("id") for p in app.findall("iq:products/iq:product", NS)) == MODELS,
            "Unexpected Solo device matrix")
    require({p.get("id") for p in app.findall("iq:permissions/*", NS)} ==
            {"Fit", "FitContributor", "Communications"}, "Review permission changes")
    resources = ET.parse(ROOT / "resources/resources.xml")
    ET.parse(ROOT / "resources" / resources.find("bitmap[@id='Icon']").attrib["filename"])
    strings = {"@Strings." + item.get("id") for item in resources.findall("string") if item.text}
    for key in ("PlanCode", "BikeCode"):
        prop = resources.find(f"properties/property[@id='{key}']")
        require(prop is not None and prop.get("type") == "number" and prop.text == "0",
                f"{key} must start disabled")
    fields = resources.findall("fitContributions/fitField")
    require([m.get("id") for m in fields] == ["0", "1", "2", "3", "4"] and
            all(m.get("unitLabel") in strings and m.get("dataLabel") in strings for m in fields),
            "Invalid Solo FIT resource labels")
    source = (ROOT / "source/SoloWorkout.mc").read_text()
    expected = ["code", "alerts", "grams", "water", "drinks"]
    for i, name in enumerate(expected):
        kind = "UINT32" if i == 0 else "UINT16"
        require(f'createField("fuelplan_{name}", {i}, Fit.DATA_TYPE_{kind}' in source,
                f"FIT field {i} must match the dashboard importer")
    require("Fit.MESG_TYPE_SESSION" in source and ':units=>"FP1S"' in source,
            "Expected tagged Solo session summaries")
    jungle = (ROOT / "monkey.jungle").read_text()
    require("base.sourcePath = source;../shared" in jungle and "simulator" not in jungle,
            "The activity generator must never enter production builds")
    tests = (ROOT / "source/Tests.mc").read_text()
    names = re.findall(r"\(:test\)\s+function\s+(\w+)\(", tests)
    require({"soloPlanGates", "soloExplicitIntake", "soloThirstOnly", "soloBoundedHistory",
             "soloPauseAndResume", "soloSessionGuards", "soloConfirmedCue"}.issubset(names), "Missing Solo tests")
    print("Solo resource, device and FIT checks passed (no native execution).", flush=True)
    return names


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=("check", "build", "test"))
    parser.add_argument("--device", choices=MODELS)
    args = parser.parse_args()
    names = check()
    if args.mode != "check":
        devices = [args.device] if args.device else MODELS
        run_native(args.mode, names, devices, {}, project=ROOT, prefix="FuelPlanSolo")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, subprocess.SubprocessError, ET.ParseError) as error:
        print("Solo verification failed:", error, file=sys.stderr)
        sys.exit(1)
