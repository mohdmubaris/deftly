#!/usr/bin/env bash
# Builds the App Store version, signs it with Apple's cloud signing and uploads it to TestFlight.
# Run from CI (.github/workflows/ios-release.yml). Needs ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8, APPLE_TEAM_ID,
# GOOGLE_SERVICE_INFO_PLIST (base64) and BUILD_NUMBER in the environment.
# With "--check" it needs none of them: it packages the app the same way, checks what Apple would check, uploads nothing
# and leaves Snapdeft-unsigned.ipa.
set -euo pipefail
cd "$(dirname "$0")/.."
CHECK=${1:-}
if [ "$CHECK" = "--check" ]; then APPLE_TEAM_ID=0000000000 BUILD_NUMBER=1; else for v in ASC_KEY_ID ASC_ISSUER_ID ASC_KEY_P8 APPLE_TEAM_ID GOOGLE_SERVICE_INFO_PLIST BUILD_NUMBER; do
  [ -n "${!v:-}" ] || { echo "Missing setting: $v"; exit 1; }
done; fi

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
umask 077
if [ "$CHECK" != "--check" ]; then
KEY="$TMP/AuthKey_$ASC_KEY_ID.p8"
printf '%s\n' "$ASC_KEY_P8" > "$KEY"

PLIST=Snapdeft/Resources/GoogleService-Info.plist
printf '%s' "$GOOGLE_SERVICE_INFO_PLIST" | base64 --decode > "$PLIST"
GOOGLE_ID=$(/usr/libexec/PlistBuddy -c "Print :REVERSED_CLIENT_ID" "$PLIST")
sed -i '' "s/com\.googleusercontent\.apps\.REPLACE_ME/$GOOGLE_ID/g" project.yml
AUTH=(-allowProvisioningUpdates -authenticationKeyPath "$KEY" -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID")
fi
xcodegen generate

# The archive is signed "ad hoc" so it keeps its entitlements without needing a registered iPhone;
# the export below signs it again for the App Store.
xcodebuild -project Snapdeft.xcodeproj -scheme Snapdeft -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$TMP/Snapdeft.xcarchive" \
  CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY="-" AD_HOC_CODE_SIGNING_ALLOWED=YES CODE_SIGNING_REQUIRED=NO \
  DEVELOPMENT_TEAM="$APPLE_TEAM_ID" CURRENT_PROJECT_VERSION="$BUILD_NUMBER" archive | grep -E "error:|warning: .*(sign|entitle)|ARCHIVE"

APP="$TMP/Snapdeft.xcarchive/Products/Applications/Snapdeft.app"
rights() { codesign -d --entitlements - --xml "$1" 2>/dev/null || true; }
have=$(rights "$APP")
for want in applesignin aps-environment group.com.snapdeft iCloud.com.snapdeft associated-domains; do
  [[ "$have" == *"$want"* ]] || { echo "error: the packaged app lost its permission: $want"; exit 1; }
done
for x in SnapdeftWidgets SnapdeftShare; do
  [[ "$(rights "$APP/PlugIns/$x.appex")" == *group.com.snapdeft* ]] || { echo "error: $x lost its app group"; exit 1; }
done
if [ "$CHECK" = "--check" ]; then
  mkdir "$TMP/Payload" && cp -R "$APP" "$TMP/Payload/"
  (cd "$TMP" && zip -qry Snapdeft-unsigned.ipa Payload) && mv "$TMP/Snapdeft-unsigned.ipa" .
  echo "Ready for TestFlight: packaged and checked, nothing uploaded"
  exit 0
fi

cat > "$TMP/export.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>upload</string>
  <key>signingStyle</key><string>automatic</string>
  <key>teamID</key><string>$APPLE_TEAM_ID</string>
  <key>manageAppVersionAndBuildNumber</key><false/>
  <key>iCloudContainerEnvironment</key><string>Production</string>
</dict></plist>
PLIST
xcodebuild -exportArchive -archivePath "$TMP/Snapdeft.xcarchive" -exportPath "$TMP/out" -exportOptionsPlist "$TMP/export.plist" "${AUTH[@]}"
echo "Uploaded build $BUILD_NUMBER to App Store Connect"
