# Local fixture runbook

Start with the [root quick start](../README.md). For a fresh cache, a developer with registry access can omit only the offline flag on the first frozen install. Keep real keys outside the checkout. The template [.env.example](../.env.example) describes settings, including optional live settings. Use an isolated shell without live environment variables.

## Database and process checks

Windows smoke uses the installed PostgreSQL 18 binaries, an ephemeral port and disposable credentials. For a persistent development database, use a local PostgreSQL 18.3 server with a dedicated database named ie307_sl00_dev on 127.0.0.1. Alternatively, with Docker, a cached pinned image and IE307_LOCAL_POSTGRES_PASSWORD set privately, start [Compose](../infra/compose.yaml) using `docker compose -f infra/compose.yaml up -d postgres`. Set DATABASE_URL in each shell to the local connection URI including the URL-encoded password, port 55432 and database ie307_sl00_dev. Never target a shared database.

```powershell
pnpm --dir apps/api exec prisma migrate deploy
pnpm --dir apps/api exec prisma migrate status
node apps/worker/dist/main.js --check
node apps/api/dist/main.js
```

The worker exits after checking connectivity. The API listens at 127.0.0.1:3000 by default. In a second terminal run `Invoke-RestMethod http://127.0.0.1:3000/health/live` and repeat for `/health/ready`. Readiness requires the migrated inventory table. Stop with Ctrl+C. Use `docker compose -f infra/compose.yaml stop postgres` for Compose.

## Regression

After building, use the following commands with Firebase CLI 16.0.1 already in the npm cache. The test named groq-cloud uses stub transports. Keep operational live scripts out of the test command.

```powershell
node scripts/sl00-ci/no-live.mjs
node scripts/sl00-ci/contracts.mjs
node --test scripts/sl00-ci/*.test.mjs apps/api/test/foundation/sl00.adapters.test.mjs apps/api/test/foundation/sl00.push.test.mjs apps/api/test/foundation/sl00.firebase-native-binding.test.mjs apps/api/test/foundation/sl00.groq-cloud.test.mjs apps/api/test/foundation/sl00.groq-diagnostic.test.mjs apps/api/spikes/sl00-offline/*.test.mjs
npm.cmd exec --offline --yes --package=firebase-tools@16.0.1 -- firebase emulators:exec --only auth --project demo-ie307-sl00 --config scripts/firebase-emulator.json 'node --test apps/api/test/foundation/sl00.firebase.test.mjs apps/api/test/foundation/sl00.ios-fixture.test.mjs'
pnpm smoke:db:windows
git diff --check
node scripts/sl00-ci/audit.mjs
```

The audit covers tracked files and the current HEAD ancestry. Scan each outgoing history separately and inspect staged additions before publication.

## Mobile

Windows SL01 PowerShell and Git Bash use npm.cmd for Firebase flags. See [owner preflight and demo](SL01.md). On other platforms use npm in place of npm.cmd.

Use a dedicated fixture checkout. The development client requires native Firebase modules. Start Auth Emulator in a separate terminal with `npm.cmd exec --offline --yes --package=firebase-tools@16.0.1 -- firebase emulators:start --only auth --project demo-ie307-sl00 --config scripts/firebase-emulator.json`. Use only the synthetic project. Check for existing ignored native files before preparation.

On Windows with Android Studio, JDK and a running AVD, use a short checkout path. For an already installed fixture client run the following.

```powershell
node scripts/prepare-android-fixture.mjs
$env:EXPO_PUBLIC_FIREBASE_EMULATOR_URL='http://10.0.2.2:9099'
pnpm --filter @ie307/mobile exec expo start --dev-client --offline
```

For a separately authorized local Android build use `pnpm --filter @ie307/mobile exec expo run:android`. On macOS use Xcode and CocoaPods, `node scripts/prepare-ios-fixture.mjs` and `export EXPO_PUBLIC_FIREBASE_EMULATOR_URL=http://127.0.0.1:9099`. Start the existing fixture client with the same Expo start command. A future iOS build requires separate slice approval. The [manual B05 workflow](../.github/workflows/sl00-b05-compatibility.yml) is historical and exhausted. Its disposable CI entry is separate from normal mobile startup.

## Shared PR checks

CI / Linux fixture checks runs once per eligible private internal non-draft PR event targeting main. Verify the checkout and both parents in the summary. The ten-minute job uses a fresh PostgreSQL 18.3 service, sequential migrations, DB smoke, context tests with mocked identity and then one Auth Emulator process for serial fixture and identity suites. Use Linux npm exec in CI. The iOS verifier suite only tests a local server. No device build or provider credentials. Extend this job by reviewed PR when adding slices. A skipped or unsuccessful run is not acceptance. Check cost and authorization before any new event.
