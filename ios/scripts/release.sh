#!/usr/bin/env bash
# Builds the App Store version, signs it with Apple's cloud signing and uploads it to TestFlight.
# Run from CI (.github/workflows/ios-release.yml). Needs ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8, APPLE_TEAM_ID,
# GOOGLE_SERVICE_INFO_PLIST (base64) and BUILD_NUMBER in the environment.
set -euo pipefail
cd "$(dirname "$0")/.."
for v in ASC_KEY_ID ASC_ISSUER_ID ASC_KEY_P8 APPLE_TEAM_ID GOOGLE_SERVICE_INFO_PLIST BUILD_NUMBER; do
  [ -n "${!v:-}" ] || { echo "Missing setting: $v"; exit 1; }
done

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
umask 077
KEY="$TMP/AuthKey_$ASC_KEY_ID.p8"
printf '%s\n' "$ASC_KEY_P8" > "$KEY"

PLIST=Snapdeft/Resources/GoogleService-Info.plist
printf '%s' "$GOOGLE_SERVICE_INFO_PLIST" | base64 --decode > "$PLIST"
GOOGLE_ID=$(/usr/libexec/PlistBuddy -c "Print :REVERSED_CLIENT_ID" "$PLIST")
sed -i '' "s/com\.googleusercontent\.apps\.REPLACE_ME/$GOOGLE_ID/g" project.yml
xcodegen generate

AUTH=(-allowProvisioningUpdates -authenticationKeyPath "$KEY" -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID")

# The archive is signed "ad hoc" so it keeps its entitlements without needing a registered iPhone;
# the export below signs it again for the App Store.
xcodebuild -project Snapdeft.xcodeproj -scheme Snapdeft -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$TMP/Snapdeft.xcarchive" \
  CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY="-" AD_HOC_CODE_SIGNING_ALLOWED=YES CODE_SIGNING_REQUIRED=NO \
  DEVELOPMENT_TEAM="$APPLE_TEAM_ID" CURRENT_PROJECT_VERSION="$BUILD_NUMBER" archive | grep -E "error:|warning: .*(sign|entitle)|ARCHIVE" 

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
