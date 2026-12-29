#!/usr/bin/env bash
# Generates the Xcode project, runs the logic tests on a simulator and compiles the app.
# Run from ios/. Needs Xcode 26+ and XcodeGen (brew install xcodegen).
set -euo pipefail
cd "$(dirname "$0")/.."

xcodegen generate

SIM=$(xcrun simctl list devices available -j | python3 -c '
import json, sys
devices = json.load(sys.stdin)["devices"]
found = [d["udid"] for runtime in sorted(devices, reverse=True) if "iOS" in runtime for d in devices[runtime] if d["name"].startswith("iPhone")]
print(found[0] if found else "")')
[ -n "$SIM" ] || { echo "No iPhone simulator is installed"; exit 1; }

mkdir -p build
run() {
  local log="build/$1.log"; shift
  if ! xcodebuild "$@" -IDEBuildingContinueBuildingAfterErrors=YES CODE_SIGNING_ALLOWED=NO > "$log" 2>&1; then
    # Show every compiler error once, not only the first few.
    grep -E "error:|Testing failed|✘|failed -" "$log" | sort -u | head -150 || true
    tail -20 "$log"
    exit 1
  fi
}
run app -project Snapdeft.xcodeproj -scheme Snapdeft -configuration Debug -destination "id=$SIM" -derivedDataPath build build
run tests -project Snapdeft.xcodeproj -scheme Snapdeft -destination "id=$SIM" -derivedDataPath build -only-testing:SnapdeftTests test
echo "Build and tests passed"
