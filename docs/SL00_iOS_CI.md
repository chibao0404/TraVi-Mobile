# SL00 · B05 iOS Native Compatibility & CI

**GATE 0 OPEN · SL01 NOT_STARTED.** Workflow and native harness prepared. GitHub Actions has no run for the bootstrap tag. GitHub reports that the Private repository has no registered workflow and no default branch ref. Waiting for explicit approval to initialize `main` with the reviewed code and a manual-only workflow.

## WP0 · Recovery and admission

- Recovered from `ba6ae8d`, branch `sl00/b05-ios-ci`. B04.8 Android AVD and Expo live evidence retained. The GitHub API initially reported Public. The owner changed visibility, and GitHub now reports Private with ADMIN access.
- Owner current billing confirmed $0 used / $18 included compute, 0 / 2 GB included storage, $0 budget with Usage blocked enabled and included usage alerts on. CLI billing read returned HTTP 404 and requested an additional user scope. Admission uses the owner confirmation. Billing and permissions unchanged.
- The approved bootstrap tag `sl00-b05-ci-v1` was published to the Private repo and resolves to `513dd2ddfe75cff5bef95a90011b6f0894250a09`. No branch refs were published. GitHub reports 0 workflows and 0 runs. The default branch field says `main`, but its ref does not exist.
- Scanned 139 tracked files and 308 historical blobs reachable from the uploaded source, including known credential patterns, signed URLs and sensitive file paths. No matches. The scan is a targeted check, with additional verification that cloud Firebase configs are ignored.
- Authorized cap is 2 Linux job attempts at 20 minutes and 2 macOS job attempts at 60 minutes. One Linux and one macOS job would consume at most an estimated $3.84 of included compute under the approved reference rates. Actual usage for B05 at this checkpoint is 0 Linux, 0 macOS, 0 artifact uploads and 0 provider-live requests.

## WP1–WP3 · Implemented and locally checked

- Workflow gates macOS on Linux success. It uses `ubuntu-24.04`, `macos-26` ARM64 and Xcode 26.4.1 with a preinstalled iPhone 17 iOS 26.4 simulator target. Three GitHub-hosted actions are full-SHA pinned. Repository contents permission is read, checkout credentials are not persisted, artifacts retain seven days. Config validation used YAML parsing and Bash syntax checks. [GitHub hosted runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) · [macOS image inventory](https://github.com/actions/runner-images/blob/main/images/macos/macos-26-arm64-Readme.md) · [Expo SDK 57 requirements](https://docs.expo.dev/versions/v57.0.0/)
- Linux job provisions the pinned PostgreSQL 18.3 digest, checks server version, applies migration and repeats it, then runs existing database and health probes. The Windows Docker Linux engine is unavailable. This job has not executed.
- iOS job creates the existing synthetic Firebase plist, prebuilds iOS, installs Pods, builds a Debug Simulator Development Client, installs it, then uses Metro and a loopback verifier. The development-only screen is gated to iOS and the fixture project. The harness records native Firebase Anonymous and Email/Password with refresh, sign-out and cleanup, invalid/wrong identity, unreachable verifier, SecureStore relaunch, TTS callbacks and read-only permissions. Data reaching evidence is enum-only. The actual iOS runner has not executed.
- Local Windows checks passed frozen strict-peer install, build, mobile typecheck, 18/18 adapter/binding/push fixtures, 1/1 Firebase Auth Emulator, and 1/1 B05 fixture verifier integration. Contract check read 10 JSON files and 40 unique OpenAPI operations, resolved local refs and confirmed provider flags off. iOS development JavaScript export PASS, SHA-256 `83354bf6d29e2ee50b574e4ca16ff16a82852fba32015e1eb1b989a374ab2752`. This is static bundle evidence.
- Picker select/preview/cancel, camera capture/unavailable recovery, audio record/playback and local notification receive/tap do not have unattended Simulator assertions in this revision. Permission reads and TTS callbacks are recorded separately. Actual hearing, physical iPhone/iPad, iOS Cloud Auth, APNs and simulated push remain outside observed coverage.

## WP4 · Acceptance at checkpoint

| ID | Status | Evidence and gap |
| --- | --- | --- |
| CI-01 | PASS | Local and private remote reconciled, owner budget confirmed, outgoing Git scanned. |
| CI-02 | BLOCKED | YAML and pins checked locally. Tag exists but GitHub registered no workflow/run with no default branch. |
| CI-03 | NOT_RUN | Local tools and fixture tests PASS. Linux Actions job not started. |
| CI-04 | NOT_RUN | Pinned PostgreSQL integration wired. No Linux Docker job evidence. |
| CI-05 | PASS | Zero jobs, artifacts and provider calls. Budget and permission settings unchanged. |
| IO-01 | BLOCKED | Runner/Xcode selected from official inventory. No actual runner allocation. |
| IO-02 | NOT_RUN | iOS JavaScript export PASS, native Xcode build not run. |
| IO-03 | NOT_RUN | Simulator install/launch and native UI unobserved. |
| IO-04 | NOT_RUN | Local verifier fixture PASS. Native Firebase SDK on Simulator unobserved. |
| IO-05 | NOT_RUN | Permission reads prepared. Picker and camera workflows unobserved. |
| IO-06 | NOT_RUN | Audio permission read prepared. Record/stop/playback unobserved. |
| IO-07 | NOT_RUN | Sentinel write/read/relaunch/delete harness prepared. |
| IO-08 | NOT_RUN | Vietnamese voice and lifecycle callbacks instrumented. Actual sound remains separate. |
| IO-09 | NOT_RUN | Notification permission read prepared. Receive/tap and optional simulated push unobserved. |
| IO-10 | NOT_RUN | Local verifier rejects invalid/wrong identity. Simulator error/recovery unobserved. |
| IO-11 | PASS | Validation scope, source and evidence recorded. Android and provider live history retained. |

Next admission requires explicit approval for the initial default branch ref. GitHub documents that manual dispatch only becomes available after the workflow is on the default branch. After Linux passes, an approved macOS job can run within the same allowance. Delta for Implementation v1.1 remains a proposal covering CI pinning, emulator isolation, retention and platform gaps. [GitHub manual dispatch](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)
