#!/usr/bin/env bash
# Pictures of the real app in the simulator, for the App Store. Run after ci-build.sh; writes ios/shots/*.png.
set -uo pipefail
cd "$(dirname "$0")/.."
APP=build/Build/Products/Debug-iphonesimulator/Snapdeft.app
mkdir -p shots
pick() { xcrun simctl list devices available -j | python3 -c '
import json, sys
found = [d["udid"] for r, ds in sorted(json.load(sys.stdin)["devices"].items(), reverse=True) if "iOS" in r for d in ds if sys.argv[1] in d["name"]]
print(found[0] if found else "")' "$1"; }
one() { # device name, prefix, looks
  local id; id=$(pick "$1"); [ -n "$id" ] || { echo "No $1"; return; }
  xcrun simctl boot "$id" 2>/dev/null; xcrun simctl bootstatus "$id" -b >/dev/null
  xcrun simctl status_bar "$id" override --time 9:41 --batteryState charged --batteryLevel 100 --cellularBars 4 --wifiBars 3
  xcrun simctl install "$id" "$APP" || return
  for look in $3; do
    xcrun simctl ui "$id" appearance "$look"
    for place in home library settings tools/scanner tools/qr tools/background tools/compressor tools/recorder tools/converter tools/notes tools/pdf-editor; do
      xcrun simctl launch --terminate-running-process "$id" com.snapdeft -onboarded YES -shot "$place" >/dev/null
      sleep 14
      xcrun simctl io "$id" screenshot "shots/$2-$look-${place#tools/}.png" >/dev/null 2>&1
      xcrun simctl spawn "$id" launchctl list | grep -q com.snapdeft || echo "NOT RUNNING after opening: $place"
    done
  done
  xcrun simctl shutdown "$id"
}
one "Pro Max" iphone "light"
one "iPad Pro 13" ipad "light"
ls -la shots
# Any crash, with the line it happened on.
for f in ~/Library/Logs/DiagnosticReports/Snapdeft*; do
  [ -f "$f" ] || continue
  cp "$f" shots/; echo "CRASH: $f"
done
