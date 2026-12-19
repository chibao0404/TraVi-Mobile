import { readFile, writeFile } from "node:fs/promises";

const file = new URL("../apps/mobile/GoogleService-Info.plist", import.meta.url);
const fixture = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PROJECT_ID</key><string>demo-ie307-sl00</string>
  <key>GOOGLE_APP_ID</key><string>1:123456789012:ios:0000000000000000</string>
  <key>GCM_SENDER_ID</key><string>123456789012</string>
  <key>BUNDLE_ID</key><string>com.travi.ie307</string>
  <key>PLIST_VERSION</key><string>1</string>
  <key>API_KEY</key><string>demo-ie307-sl00-local-only</string>
  <key>IS_ANALYTICS_ENABLED</key><false/>
  <key>IS_SIGNIN_ENABLED</key><true/>
</dict>
</plist>
`;
try {
  await writeFile(file, fixture, { flag: "wx" });
} catch (error) {
  if (error.code !== "EEXIST") throw error;
  if (await readFile(file, "utf8") !== fixture) throw new Error("Existing iOS Firebase fixture differs");
}
