const blocked = [
  "GROQ_API_KEY", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY",
  "GOOGLE_APPLICATION_CREDENTIALS", "FIREBASE_TOKEN", "FIREBASE_CLIENT_EMAIL", "FIREBASE_PRIVATE_KEY",
  "EXPO_TOKEN", "EXPO_ACCESS_TOKEN", "SL00_PUSH_ACCESS_TOKEN", "EXPO_PUBLIC_SL00_FIREBASE_VERIFY_URL",
];
const present = blocked.filter(key => Boolean(process.env[key]));
if ((process.env.WEATHER_LIVE_ENABLED ?? "false") !== "false" || process.env.WEATHER_PROFILE || (process.env.EXPO_PUBLIC_WEATHER_SOURCE ?? "FIXTURE") !== "FIXTURE" || present.length || process.env.FIREBASE_AUTH_MODE === "cloud" || process.env.EXPO_PUBLIC_SL00_FIREBASE_MODE === "cloud") {
  throw new Error("Live configuration is forbidden in B05: " + present.join(", "));
}
console.log("B05 fixture environment guard passed");
