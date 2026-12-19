import { writeFile } from "node:fs/promises";

const file = new URL("../apps/mobile/google-services.json", import.meta.url);
const config = {
  project_info: { project_number: "123456789012", project_id: "demo-ie307-sl00" },
  client: [{
    client_info: {
      mobilesdk_app_id: "1:123456789012:android:0000000000000000",
      android_client_info: { package_name: "com.travi.ie307" },
    },
    oauth_client: [],
    api_key: [{ current_key: "demo-ie307-sl00-local-only" }],
    services: {},
  }],
  configuration_version: "1",
};

try {
  await writeFile(file, JSON.stringify(config, null, 2) + "\n", { flag: "wx" });
} catch (error) {
  if (error.code !== "EEXIST") throw error;
  const { readFile } = await import("node:fs/promises");
  const current = JSON.parse(await readFile(file, "utf8"));
  if (current.project_info?.project_id !== config.project_info.project_id) throw new Error("Existing Firebase config belongs to a different project");
}
