import { readFileSync } from "node:fs";
import { applicationDefault, initializeApp } from "firebase-admin/app";

type FirebaseEnvironment = NodeJS.ProcessEnv;
export const cloudSpikePath = "/__sl00/firebase/cloud/verify";

export function createCloudSpikeApp(env: FirebaseEnvironment = process.env, name = "sl00-cloud") {
  if (env.FIREBASE_AUTH_MODE !== "cloud" || env.FIREBASE_AUTH_EMULATOR_HOST !== undefined) {
    throw new Error("SL00_CLOUD_MODE_REQUIRED_WITHOUT_EMULATOR");
  }

  const projectId = env.FIREBASE_PROJECT_ID;
  const credentialsPath = env.GOOGLE_APPLICATION_CREDENTIALS;
  if (!projectId || !/^[a-z][a-z0-9-]{4,29}$/.test(projectId) || projectId.startsWith("demo-") || !credentialsPath) {
    throw new Error("SL00_CLOUD_PROJECT_AND_ADC_REQUIRED");
  }

  let matchesProject = false;
  try {
    const metadata = JSON.parse(readFileSync(credentialsPath, "utf8").replace(/^\uFEFF/, ""));
    matchesProject = metadata.type === "service_account" && metadata.project_id === projectId;
  } catch {
    throw new Error("SL00_ADC_CONFIGURATION_INVALID");
  }
  if (!matchesProject) throw new Error("SL00_ADC_PROJECT_MISMATCH");

  return initializeApp({ projectId, credential: applicationDefault() }, name);
}

export function matchesNativeSpikeIdentity(
  claims: { uid: string; aud: string; firebase: { sign_in_provider?: string } },
  projectId: string | undefined,
  expectedUid: string | string[] | undefined,
  expectedProvider: string | string[] | undefined,
) {
  return !!projectId && claims.aud === projectId
    && typeof expectedUid === "string" && expectedUid.length > 0 && claims.uid === expectedUid
    && (expectedProvider === "anonymous" || expectedProvider === "password")
    && claims.firebase.sign_in_provider === expectedProvider;
}
