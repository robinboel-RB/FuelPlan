"""Sign the unsigned 0.8.0 release locally with the existing Android key.

Requires Android SDK build-tools 35.0.0, Java and Python 3. No network or Gradle.
The private key stays in the signing environment. Only apksigner prompts for it.
"""
import argparse
import hashlib
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import zipfile

PACKAGE = "be.fuelplan.watch"
CERT = "f02074880c587b3eccdb555763d210fe6aff7fea001c36561c4835d04c50d578"
VERSION = "0.8.0"
ROOT = Path(__file__).resolve().parent
PHONE = "FuelPlan-Android-" + VERSION + ".apk"
WATCH = "FuelPlan-Galaxy-Watch-" + VERSION + ".apk"


def require(ok, message):
    if not ok:
        raise ValueError(message)


def check_manifest(tools, path, watch):
    data = subprocess.check_output([tools / "aapt", "dump", "badging", path], text=True)
    code = 17 if watch else 16
    require(data.startswith(f"package: name='{PACKAGE}' versionCode='{code}' versionName='{VERSION}'"),
            f"Wrong app ID, version or device in {path.name}")
    require(("android.hardware.type.watch" in data) == watch, "Wrong device type")
    require("application-debuggable" not in data, "Debug build refused")


def check_signer(tools, path):
    result = subprocess.check_output([tools / "apksigner", "verify", "--print-certs", path], text=True)
    certs = re.findall(r"^Signer #\d+ certificate SHA-256 digest: ([0-9a-f]+)$", result, re.M)
    require(certs == [CERT], "Signer does not match public FuelPlan 0.7.0. Do not uninstall the existing app.")


def assemble(tools, destination, sign):
    # Both inputs must be unsigned release builds without a stale bundled watch.
    phone = ROOT / "phone-unsigned.apk"
    watch = ROOT / "watch-unsigned.apk"
    for path, wrist in ((phone, False), (watch, True)):
        check_manifest(tools, path, wrist)
        with zipfile.ZipFile(path) as archive:
            require(not any(name.endswith(".apk") for name in archive.namelist()), "Unexpected nested APK")
    require(not destination.exists(), "Use a new output directory")
    with tempfile.TemporaryDirectory(dir=destination.parent) as temp:
        tmp = Path(temp)
        result = tmp / "signed"
        result.mkdir()
        sign(watch, result / WATCH)
        check_signer(tools, result / WATCH)
        merged = tmp / "merged.apk"
        shutil.copyfile(phone, merged)
        with zipfile.ZipFile(merged, "a") as archive:
            archive.write(result / WATCH, "assets/" + WATCH, compress_type=zipfile.ZIP_DEFLATED)
        aligned = tmp / "aligned.apk"
        subprocess.run([tools / "zipalign", "-P", "16", "4", merged, aligned], check=True)
        sign(aligned, result / PHONE)
        check_signer(tools, result / PHONE)
        for package, wrist in ((result / WATCH, True), (result / PHONE, False)):
            check_manifest(tools, package, wrist)
            subprocess.run([tools / "zipalign", "-c", "-P", "16", "4", package], check=True)
        with zipfile.ZipFile(result / PHONE) as archive:
            require(archive.read("assets/" + WATCH) == (result / WATCH).read_bytes(), "Embedded APK differs")
        hashes = "".join(hashlib.sha256((result / name).read_bytes()).hexdigest() + "  " + name + "\n"
                         for name in (PHONE, WATCH))
        (result / "SHA256SUMS").write_text(hashes)
        result.rename(destination)
        print(hashes, end="")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tools", type=Path, required=True)
    parser.add_argument("--keystore", type=Path, required=True)
    parser.add_argument("--alias")
    parser.add_argument("--output", type=Path, default=ROOT / "FuelPlan-0.8.0")
    args = parser.parse_args()
    def sign(source, target):
        command = [args.tools / "apksigner", "sign", "--ks", args.keystore,
                   "--v4-signing-enabled", "false"]
        if args.alias:
            command.extend(["--ks-key-alias", args.alias])
        subprocess.run([*command, "--out", target, source], check=True)
    assemble(args.tools, args.output, sign)


if __name__ == "__main__":
    main()
