# SL00 · B05 iOS Native Compatibility & CI

**GATE 0 OPEN · SL01 DESIGN_APPROVED / NOT_STARTED.** Owner accepted the B05.4 partial result and E1–E6 carry-over. Acceptance tests remain required.

## B05.4 · Final closeout · PARTIAL PASS reviewed

[Run 50774971932](https://github.com/chibao0404/TraVi-Mobile/actions/runs/50774971932) · attempt 1 · sl00/b05-ios-ci · a9ca956c0f794ef6c04344a0600c3b44f829f895. Linux 156686696276 passed in 101 s. macOS 156687667381 started 3 s later and failed in 1724 s. [Summary and hashes](evidence/b05-50774971932/summary.json) · [Runner](evidence/b05-50774971932/ios.txt) · [Events](evidence/b05-50774971932/results.json.events) · [Partial report](evidence/b05-50774971932/results.json) · [Prior run](evidence/b05-50765092623/summary.json)

### WP0 preflight

| Check | Result | Evidence |
|---|---|---|
| Recovery, private ref, prior runs | PASS | f38281c local, cff23f8 remote, four previous runs |
| Billing and admission | PASS | Owner dashboard $5.63 of $18 used, $0 billable, 0 of 2 GB. Owner confirmed $0 usage block. Ceiling estimate $7.858. |
| Frozen lock, strict peers, build and mobile | PASS | pnpm install --offline --frozen-lockfile --strict-peer-dependencies, pnpm build, pnpm check:mobile, clean lock diff |
| Offline and failure paths | PASS | 100/100 including transport rejection, abort, SDK failure, deadline, no overlapping auth, incomplete success rejection and existing fixtures |
| Auth Emulator and verifier | PASS | 4/4 including partial, terminal, replay rejection and conditional relaunch. Windows CLI 16.0.1 config HTTP 200 in 106 ms, signIn and emailPrivacyConfig objects |
| PostgreSQL 18 and contracts | PASS | 3/3 isolated database and HTTP, repeat migration and worker. 10 JSON files and 40 operations |
| Workflow, Bash, watchdog, guards | PASS | YAML parsed, SHA pins, 10/35 minutes, same SHA, bash -n, Python AST, no-live inside and outside CLI |
| Candidate scan | PASS | 167 files, 382 historical blobs, 0 findings |
| Native runtime before dispatch | NOT_RUN | Windows preflight only |

### WP1 comparison

| Scope | B05.3 cff23f8 | B05.4 a9ca956 |
|---|---|---|
| Linux | PASS 23/23 | PASS 25/25 |
| Xcode Debug build / Simulator install | PASS / PASS | PASS / PASS |
| Startup, PID, Metro, JS, router and screen | PASS | PASS PID 48809 through failure |
| Default Firebase app / verifier phase | PASS / PASS | PASS / PASS |
| Host Auth Emulator config | NOT_RUN | PASS 200 before build, runtime and launch, 71/1086/274 ms |
| App HTTP / SDK binding call | FAIL combined, attribution inconclusive | PASS 200 valid shape / PASS configuration call only |
| Anonymous | NOT_RUN | FAIL group |
| Password registration and login | NOT_RUN | BLOCKED by guest failure |
| Token verification / refresh / sign-out | NOT_RUN | BLOCKED (0 verified) / NOT_RUN / NOT_RUN |
| Invalid token / wrong identity | NOT_RUN | PASS one rejection / NOT_RUN |
| Unreachable verifier handling | NOT_RUN | PASS |
| SecureStore write and readback | NOT_RUN | FAIL grouped assertion |
| Relaunch, persistence and delete | NOT_RUN | NOT_RUN because write/readback unverified |
| TTS completion and stop | NOT_RUN | FAIL group, substage unknown |
| Mic, photo, camera, notifications | NOT_RUN | PASS read only, all four UNDETERMINED |
| First report | FAIL timeout | PASS partial accepted |
| Account cleanup | NOT_RUN | INCONCLUSIVE, no deletion marker |
| Simulator / emulator cleanup | PASS / INCONCLUSIVE | PASS shutdown / CLI stop observed, final listener state INCONCLUSIVE |
| Physical hardware / APNs | BLOCKED / NOT_RUN | BLOCKED / NOT_RUN |

First observed failure was secureStoreWrite at 10:25:59.582 UTC. The verifier accepted the partial report at 10:26:06.389. The runner stopped at the SecureStore guard. This is the confirmed reason for exit 1. The prior combined timeout did not recur. Root causes of the three failing groups remain UNCONFIRMED. No evidence ties NETWORK_REFUSED to Auth Emulator. The deliberate unreachable-verifier test also exercises network failure.

### Implementation v1.1 delta for owner review

Retain direct launch, pinned single emulator lifecycle, strict config status/shape, independent negative and device probes, serialized auth, terminal reporting, conditional relaunch and watchdog. The SDK binding call returns without a native acknowledgment. Native identity requires verifier counts. A timed-out group can still finish in the background. Cleanup remains unverified without a deletion marker.

In an independently approved SL01 test, capture filtered Keychain OSStatus for write and read separately and the SDK error category before verification. Inspect signing and entitlements on the test device. In SL07 collect distinct speech start, completion and stop callbacks. Keep all acceptance thresholds. [GATE 0 review and exceptions](SL00_Compatibility.md). No B05 repetition.

Linux 5/5 and macOS 4/4. Rounded compute 2 × $0.006 + 29 × $0.062 = $1.810 incremental, $7.438 cumulative. $0.562 estimate headroom. Post-run billing unknown. Seven-day artifacts 230 + 4292 bytes, cumulative 26884 bytes. Zero live provider calls. GATE 0 OPEN · SL01 DESIGN_APPROVED / NOT_STARTED.

## Superseded observations and execution plans

All following sections are historical. B05 is closed.

## Historical B05.3 · Owner review · runtime reached, Auth Emulator probe failed

[Run 50765092623](https://github.com/chibao0404/TraVi-Mobile/actions/runs/50765092623) · cff23f87b1ac77b0160c53f0cd2fe53a545324cc · [per-probe evidence](evidence/b05-50765092623/summary.json) · [native timeline](evidence/b05-50765092623/ios.txt) · [JS events](evidence/b05-50765092623/results.json.events)

- WP1–2. Recovered c4fa436 plus 0419e41. Expo 57.0.34, dev-client 57.0.22. The installed EXDevLauncherController.m reads --initialUrl from process arguments and selects loadApp on Simulator. This is version-specific source behavior. simctl launch forwarded the loopback URL directly. No separate openurl operation. The new path does not establish what blocked the previous run. [Expo SDK 57](https://docs.expo.dev/versions/v57.0.0/sdk/dev-client/)
- WP3–4. Installed container, bundle identifier, executable, ie307 scheme and ATS local networking verified. Xcode 26.4.1 ARM64 Debug, iPhone 17 iOS 26.4 family. PID 46193 matched the executable in five samples through failure. Local Vision classified none of five screens. Dialog identity INCONCLUSIVE. No automated consent. Only layout thumbnails and category labels retained. No matched crash report. NETWORK_REFUSED lacks endpoint attribution.
- WP5–6. Runner bundle HTTP 200 at 09:26:12 UTC. Separate app-classified request HTTP 200 at 09:26:52, followed by entry, Router import return, diagnostic mount, Firebase fixture initialization and verifier phase GET PASS. Last success 09:26:54.733Z. Emulator probe START 09:26:54.750Z, FAIL 09:26:57.818Z. Outer fixture rejected before submission. Runner timed out waiting for first at 09:29:13. No relaunch. All downstream native checks in summary NOT_RUN. Simulator shutdown confirmed. Physical iOS BLOCKED, APNs NOT_RUN.
- Root cause UNCONFIRMED. The probe combines SDK configuration and GET to 127.0.0.1:9099. Its 3068 ms interval is consistent with the 3000 ms abort timer. Logs cannot separate abort, refused connection, configuration or unexpected HTTP response. Windows offline firebase-tools 16.0.1 same demo config GET returned 200 in 65 ms. This is a control only.
- Implementation v1.1 proposed delta. Keep direct launch and separate bundle markers. Before another authorized test, check port 9099 from the runner, split SDK binding and simulator GET with sanitized status, abort and transport classes, and surface a terminal failure to wait_phase immediately. Keep authentication and persistence pending. Conditional acceptance can cover demonstrated startup only if the owner agrees. An environment-only exception is unsupported.
- WP7. Frozen strict install, build, mobile typecheck, 18 fixtures, 2 emulator tests, 11 process mocks, timeout, partial report rejection, screenshot failure and shutdown trap, YAML, Bash and scan passed. Candidate audit 153 tracked files and 360 historical blobs, zero matches.
- WP8–9. Linux 112 s 23/23 PASS. macOS 1754 s FAIL. Jobs on same SHA, 3 s gap. Incremental estimated included compute $1.872, cumulative $5.628 of $8. Account billing UNKNOWN. Archives 13206 bytes this run, 22362 total. Seven-day retention. Linux 4/4 and macOS 3/3 exhausted. Zero live providers. No further dispatch. GATE 0 OPEN · SL01 NOT_STARTED.

## B05.3 Phase A · offline review at c4fa436

Historical run 50757465868 tested 735f53f. All five archived file hashes match. Git diff to c4fa436 contains evidence and documentation only. Root cause remains UNCONFIRMED.

| Hypothesis | Evidence and limits | Discriminating observation |
|---|---|---|
| System confirmation | Both 48 px images resemble a home screen with a dialog. Text unavailable. URL acceptance only records command success. | Verify direct launch before URL and compare PID after routing. |
| Expo launcher | ie307 scheme and disableOnboarding=1 match installed launcher code. This flag controls Expo onboarding. Delivery to the app is unknown. | Native PID survives URL but no JS marker. Check foreground routing separately. |
| Early exit | First sample came 49 s after URL acceptance. No crash record. | PID returned then missing or zombie indicates exit. Crash attribution needs further evidence. |
| Observer | launchctl pipeline assigned the same absence label to command errors and no regex match. Confirmed measurement defect. | Signal zero plus host ps identity and status classify missing, unreadable and mismatched separately. |
| Simulator networking | One Metro bundle is explained by the runner manifest fetch. HTTP readiness only covers host loopback. | Correlate simulator requests with JS and verifier events. |
| JS or reporting | Entry fetch suppresses network errors. Only readiness GET reached verifier. Router mount requires iOS, dev and CI flag. | Distinguish entry, mount, phase, submit and acceptance. Zero markers cannot establish a Firebase failure. |

Both startup paths request a PID from simctl launch for the selected UDID and com.travi.ie307. The binary name comes from CFBundleExecutable. Record samples immediately and after 1 and 2 additional seconds. A failed command or unparseable PID leaves startup unverified. Exit or identity mismatch stops routing. The last sample must confirm a live matching process before the existing Expo URL step. Host PID visibility and ps output still need macOS validation. Running means a live matching process, with UI and JS assessed separately.

Offline checks passed 11/11 via node --test scripts/sl00-ci/native-launch.test.mjs, Bash syntax, archive hashes and diff checks. Native execution NOT_RUN. No new runner or provider usage. GATE 0 OPEN · SL01 NOT_STARTED.

## Historical checkpoint · final controlled retest

[Run 50757465868](https://github.com/chibao0404/TraVi-Mobile/actions/runs/50757465868) · sl00/b05-ios-ci · 735f53f8fe3f9d92af53a39bd971ce5e71742927 · attempt 1. See [versioned evidence](evidence/b05-50757465868/summary.json). Earlier results below are historical.

- WP1. Installed launcher recognizes the ie307 development-client URL format and disableOnboarding=1. Router index requires dev, iOS and the CI flag. Fixture requires demo-ie307-sl00 and loopback port 9099. Prior evidence did not identify the blocking stage.
- WP2–3. Disposable CI entry delegates to Expo Router. Runner validates Metro manifest and bundle, samples process state and records thumbnails before cleanup. JS reports bounded stages to the loopback verifier. Verifier stores enum events independently of final reports. Native and Metro logs are reduced to counts. No raw screen or log retained.
- WP4. Frozen strict install, build, typecheck, YAML, Bash syntax, 10 JSON and 40 operations, deadline mock with subsequent success, 18 fixtures and 2 emulator tests passed. Local interactive Metro blocked by machine policy. Static export passed on standard Router entry. Audit 142 files and 335 historical blobs, zero matches.
- WP5. Linux 156628445252 passed 23/23 including 3 database and HTTP checks in 106 s. macOS 156629339077 followed 3 s later on the same commit. Xcode 26.4.1 ARM64 Debug build, demo plist and iPhone 17 simulator install passed. macOS failed after 1764 s.
- WP6. Last startup success was launch command acceptance at 08:37:13 UTC after runner-side bundle download. No process matched at 08:38:02 or 08:40:42. The verifier recorded only the runner readiness GET. First report timed out at 08:40:36. The [launch](evidence/b05-50757465868/launch.png) and [failure](evidence/b05-50757465868/failure.png) thumbnails show a home screen with an apparent dialog. Text is unreadable at 48 px. No evidence identifies its purpose or excludes a short-lived process. Simulator shutdown confirmed.
- CI-01–05 PASS. IO-01/02/11 PASS, IO-03 FAIL. IO-04/07/08/10 BLOCKED. IO-05/06/09 full scenarios NOT_RUN. JS and screen mount, native Firebase lifecycle, negative cases, permissions, TTS, persistence and account cleanup unverified. Physical iOS BLOCKED and APNs NOT_RUN.
- Implementation v1.1 proposed delta. Keep same-SHA dependency and filtered stage evidence. First isolate startup with direct simctl launch of com.travi.ie307, sample PID immediately and classify any foreground system prompt using an allowlist before routing to Metro. Check simulator readiness after boot. No further run authorized.
- Owner-approved caps exhausted at Linux 3/3 and macOS 2/2. Included estimate $1.872 this run, $3.756 cumulative, $4.244 below the $8 spike ceiling. Actual account billing UNKNOWN. Archives 7997 bytes this run and 9156 cumulative, retention 7 days. Zero provider-live calls. GATE 0 OPEN · SL01 NOT_STARTED.

## Historical WP0 · Recovery and admission

- Recovered from `ba6ae8d`, branch `sl00/b05-ios-ci`. B04.8 Android AVD and Expo live evidence retained. The GitHub API initially reported Public. The owner changed visibility, and GitHub now reports Private with ADMIN access.
- Owner pre-run billing confirmed $0 used / $18 included compute, 0 / 2 GB included storage, $0 budget with Usage blocked enabled and included usage alerts on. CLI billing read returned HTTP 404 and requested an additional user scope. Admission uses the owner confirmation. Billing and permissions unchanged.
- The approved bootstrap tag `sl00-b05-ci-v1` was published to the Private repo and resolves to `513dd2ddfe75cff5bef95a90011b6f0894250a09`. The tag alone registered zero workflows. The owner then approved main initialization.
- Scanned 139 tracked files and 308 historical blobs reachable from the uploaded source, including known credential patterns, signed URLs and sensitive file paths. No matches. The scan is a targeted check, with additional verification that cloud Firebase configs are ignored.
- Authorized cap is 2 Linux job attempts at 20 minutes and 2 macOS job attempts at 60 minutes. One Linux and one macOS job would consume at most an estimated $3.84 of included compute under the approved reference rates. Billing after dispatch is UNKNOWN. Estimates use whole minutes at $0.006 Linux and $0.062 macOS.

## WP1–WP3 · Implemented and locally checked

- Workflow gates macOS on Linux success. It uses `ubuntu-24.04`, `macos-26` ARM64 and Xcode 26.4.1 with a preinstalled iPhone 17 iOS 26.4 simulator target. Three GitHub-hosted actions are full-SHA pinned. Repository contents permission is read, checkout credentials are not persisted, artifacts retain seven days. Config validation used YAML parsing and Bash syntax checks. [GitHub hosted runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) · [macOS image inventory](https://github.com/actions/runner-images/blob/main/images/macos/macos-26-arm64-Readme.md) · [Expo SDK 57 requirements](https://docs.expo.dev/versions/v57.0.0/)
- Linux job provisions the pinned PostgreSQL 18.3 digest, checks server version, applies migration and repeats it, then runs existing database and health probes. The Windows Docker Linux engine is unavailable. Run 1 initialized the container and stopped before migrations.
- iOS job creates the existing synthetic Firebase plist, prebuilds iOS, installs Pods, builds a Debug Simulator Development Client, installs it, then uses Metro and a loopback verifier. The development-only screen is gated to iOS and the fixture project. The harness records native Firebase Anonymous and Email/Password with refresh, sign-out and cleanup, invalid/wrong identity, unreachable verifier, SecureStore relaunch, TTS callbacks and read-only permissions. Data reaching evidence is enum-only. See the execution ledger for observed coverage.
- Local Windows checks passed frozen strict-peer install, build, mobile typecheck, 18/18 adapter/binding/push fixtures, 1/1 Firebase Auth Emulator, and 1/1 B05 fixture verifier integration. Contract check read 10 JSON files and 40 unique OpenAPI operations, resolved local refs and confirmed provider flags off. iOS development JavaScript export PASS, SHA-256 `83354bf6d29e2ee50b574e4ca16ff16a82852fba32015e1eb1b989a374ab2752`. This is static bundle evidence.
- Picker select/preview/cancel, camera capture/unavailable recovery, audio record/playback and local notification receive/tap do not have unattended Simulator assertions in this revision. Permission reads and TTS callbacks are recorded separately. Actual hearing, physical iPhone/iPad, iOS Cloud Auth, APNs and simulated push remain outside observed coverage.

## WP4 · Acceptance at checkpoint

| ID | Status | Evidence and gap |
| --- | --- | --- |
| CI-01 | PASS | Local and private remote reconciled, owner budget confirmed, outgoing Git scanned. |
| CI-02 | PASS | Manual workflow 462146883, Linux-first dependency enforced. |
| CI-03 | PASS | Clean frozen install, contracts, generation, build, mobile typecheck, 18 fixtures and 2 Auth Emulator checks on a5c52cc. |
| CI-04 | PASS | PostgreSQL 18.3, deploy twice, status, database and HTTP probes 3/3. |
| CI-05 | PASS | Seven-day filtered artifacts, owner hard stop, zero provider calls. |
| IO-01 | PASS | ARM64 image 20261215.0569.1, Xcode 26.4.1, iOS 26.4 family, iPhone 17, demo plist verified. |
| IO-02 | PASS | Built and hashed IE307Compatibility. Bundle ID, fixture and required usage keys validated. |
| IO-03 | FAIL | Install PASS. URL submitted. First report timed out. Screen unverified. |
| IO-04 | BLOCKED | No native report. Linux verifier only. |
| IO-05 | NOT_RUN | Full flow lacks automated assertions. |
| IO-06 | NOT_RUN | Full flow lacks automated assertions. |
| IO-07 | BLOCKED | Write unverified. Relaunch never reached. |
| IO-08 | BLOCKED | No callback evidence. Hearing unverified. |
| IO-09 | NOT_RUN | Delivery scenarios unexercised. |
| IO-10 | BLOCKED | No Simulator report. Linux verifier negative tests passed separately. |
| IO-11 | PASS | Validation scope, source and evidence recorded. Android and provider live history retained. |

## Execution ledger

[Run 50746556399](https://github.com/chibao0404/TraVi-Mobile/actions/runs/50746556399) · main 89daebd · attempt 1. Linux 156593609150 on X64 image 20261129.29.1 ran 77 s ($0.012 estimated). Source guard and frozen install passed. pnpm build exited 2 with TS2305 in apps/api/src/app.ts:4. The original local check missed this clean-install dependency. CI scheduled generation after compilation. GitHub skipped macOS 156594184733. Verified linux.txt in the 232-byte artifact.

Proposed Implementation v1.1 delta covers CI pins, Auth Emulator isolation, seven-day retention and physical coverage gaps.

[Run 50748893317](https://github.com/chibao0404/TraVi-Mobile/actions/runs/50748893317) · sl00/b05-ios-ci a5c52cc · attempt 1. Clean Windows checkout reproduced TS2305 and passed after moving Prisma generation ahead of both builds. The branch workflow targets this isolated ref. Main still has the original order. Git audit found zero matches across 141 tracked files and 323 historical blobs.

Linux 156601011490 on X64 image 20261129.29.1 passed in 103 s ($0.012 estimated). Verified linux.txt in the 231-byte artifact. The [workflow](https://github.com/chibao0404/TraVi-Mobile/blob/a5c52cc170869658770478cf7ee034aaf71b5cbf/.github/workflows/sl00-b05-compatibility.yml) records exact pinned commands and versions. All required commands exited 0. Coverage from the job log and test source includes

- 18/18 fixtures covering disabled live flags, Groq transport wrappers, image normalization, offline presigning, native identity binding, notification ownership, payload, errors, polling, replay and concurrency guards.
- 2/2 Auth Emulator tests covering guest and password verification and verifier rejection of wrong or malformed identity.
- 3/3 database and HTTP tests covering partial indexes, lock contention, rollback, committed outbox and pg-boss delivery, liveness, readiness and unavailable database 503.

macOS [job 156601801311](https://github.com/chibao0404/TraVi-Mobile/actions/runs/50748893317/job/156601801311) ran 1,751 s. The uploaded ios.txt confirms native build and install. Loopback readiness checks and simctl openurl completed. The first report timed out at 07:40:43 UTC, exit 1. No results.json or screenshot was captured. The current script captures screenshots only after relaunch. The job alone cannot distinguish launcher routing, bundle loading, a blocked native probe or rejection of the report. No evidence establishes an app crash or Firebase failure.

Linux attempts 2/2, macOS 1/2. Estimated included compute $1.884 (4 Linux minutes and 30 macOS minutes). Three archives total 1,159 bytes. Actual account billing UNKNOWN. Zero live provider calls. All artifact identities and SHA-256 digests are retained in [filtered evidence](evidence/sl00-ios-ci.json). No automatic retry. The existing workflow requires a new Linux job on every dispatch. Further diagnosis needs stage-specific sanitized markers before consuming the remaining macOS attempt, plus owner approval for another Linux job or a reviewed macOS-only path bound to the passing Linux source. No merge to main.

Physical iOS, cloud authentication on iOS and APNs remain unverified. GATE 0 OPEN · SL01 NOT_STARTED.
