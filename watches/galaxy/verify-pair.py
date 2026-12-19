"""Verify direct-download or CI pairs without an attached Android device."""
import hashlib
from pathlib import Path
import re
import subprocess
import sys
import zipfile


def require(condition, message):
    if not condition:
        raise ValueError(message)


def verify(tools, phone, watch, direct):
    def run(tool, *args):
        return subprocess.check_output([tools / tool, *args], text=True)

    versions, signatures = [], []
    for package, wrist in ((watch, True), (phone, False)):
        verified = run("apksigner", "verify", "--print-certs", package)
        signatures.append(re.findall(r"^Signer #1 certificate SHA-256 digest: (\w+)$", verified, re.M))
        detail = run("aapt", "dump", "badging", package)
        match = re.search(r"^package: name='be.fuelplan.watch' versionCode='(\d+)' versionName='([0-9.]+)'", detail)
        require(match, "Unknown package, version or application id")
        code, name = match.groups()
        versions.append((code, name))
        require(("android.hardware.type.watch" in detail) == wrist, "Wrong device type")
        if direct:
            require("application-debuggable" not in detail, "Do not distribute debug builds")
            expected = "FuelPlan-" + ("Galaxy-Watch-" if wrist else "Android-") + name + ".apk"
            require(package.name == expected, "Unexpected file name")
        print(package.name, hashlib.sha256(package.read_bytes()).hexdigest())

    require(len(signatures[0]) == 1 and signatures[0] == signatures[1], "Different signers")
    require(versions[0][1] == versions[1][1] and versions[0][0] != versions[1][0], "Version mismatch")
    with zipfile.ZipFile(phone) as archive:
        assets = [s for s in archive.namelist() if s.endswith(".apk")]
        expected = "assets/FuelPlan-Galaxy-Watch-" + versions[0][1] + ".apk"
        require(assets == [expected], "Missing or unexpected watch package")
        require(archive.read(expected) == watch.read_bytes(), "Embedded APK differs")
    print("Pair verified", versions[0][1], "certificate", signatures[0][0])


if __name__ == "__main__":
    if len(sys.argv) not in (4, 5) or (len(sys.argv) == 5 and sys.argv[4] != "--debug"):
        raise SystemExit("verify-pair.py SDK_BUILD_TOOLS PHONE_APK WATCH_APK [--debug]")
    verify(*map(Path, sys.argv[1:4]), direct=len(sys.argv) == 4)
