# SL00 repository closeout · Candidate B

**GATE 0 OPEN · SL01 DESIGN_APPROVED / NOT_STARTED.** Owner reviewed the B05.4 partial result and approved E1–E6 carry-over. [Original criteria](SL00_Compatibility.md) remain required.

## RC1 · Recovery

Clean source 94b73ca175e30f95d661efab566b7df8a2da1793, 90 commits, tree 4d6c93d496bb06eb47a99c9fbade0fb2f4d67853. Local main ba6ae8d differs from cached origin/main 89daebd (80 commits, 141 files, ten commits behind source). Cached origin/sl00/b05-ios-ci is tested a9ca956, one evidence commit behind. One original worktree and author identity, zero local tags. Historical tag sl00-b05-ci-v1 was reported at 513dd2d. Current remote refs, PRs, team activity and billing are unverified offline.

The private TraVi-SL00-Review folder in the owner's profile holds SL00-original.bundle, original-refs.txt and restore.git. Archive namespace refs/archive/sl00-b054 preserves checkpoint, tested, local-main, origin-main and bootstrap-source. SHA-256 of the bundle is `3C84535D00ABDEFC1CAEB257C817951E2260AAD1306393AB05C76FBEAE4EEB46`.

Bundle verification, mirror restore and fsck passed. Nine named refs plus HEAD, all 90 original IDs and 18 Git blob hashes across three iOS summaries match, including 5/5 for B05.4. Repeat in a fresh location from the review folder.

```powershell
Get-FileHash SL00-original.bundle -Algorithm SHA256
git clone --mirror SL00-original.bundle inspection.git
git -C inspection.git fsck --full
git -C inspection.git show-ref
git -C inspection.git rev-parse refs/archive/sl00-b054/checkpoint
git -C inspection.git cat-file -t a9ca956c0f794ef6c04344a0600c3b44f829f895
```

## RC2 · Layout and inventory

[Inventory](Repository_Inventory.csv) covers 173 original paths, 16,936,542 bytes. Reference hits are literal paths or filenames, supplemented by import, test, workspace and CI review. Zero untracked nonignored files, staged or unstaged changes at freeze.

| Action | Reason and disposition |
|---|---|
| KEEP | Runtime, diagnostics, contracts, scripts, workflow, assets and evidence at original paths to preserve Expo routes, imports, test globs and hashes. Duplicate launch and js-entry PNGs in b05-50765092623 record separate stages. |
| ORGANIZE | Current decisions above history, root policy and docs index. Preserve checkpoint headings for the Whisper parser. Keep CLI and disposable CI fixtures separate from app behavior. |
| ARCHIVE / EXTERNAL | Git archive outside checkout. Real mobile Firebase config stays ignored in apps/mobile. Credentials excluded. |
| REMOVE from distribution | node_modules, apps/api/dist, apps/worker/dist, apps/mobile/.expo and generated apps/mobile/android remain ignored, outside Git. Windows warned of long paths inside ignored dependencies. No tracked deletions. |
| REVIEW_REQUIRED | Publication rights, personal metadata, team approval and private links. |

Before → after tracked paths: root 7 → 9 (AGENTS and CONTRIBUTING), docs 49 → 54 (index, runbook, map, inventory and report), apps 61, packages 30, infra 4, scripts 20 and workflow 1. Total 173 → 180.

## RC3 · History

Original graph beef8ca → … → ba6ae8d → … → 89daebd → … → a9ca956 → 94b73ca. Candidate follows the table in order plus one standards commit. [Full map](SL00_History_Map.csv) groups implementation and tests with their evidence using the exact original tree at each milestone boundary. Individual receipts, checkpoints and reversals remain accessible through the archive. These are retrospective snapshots with current commit dates. Intermediate commits have no independent test claims.

| Original range | Curated commit |
|---|---|
| beef8ca … 54a5fe2 | 1fdd523 build(sl00): establish the workspace, PostgreSQL probes and Android launcher |
| 026115f … 6a9ce8b | 7f7ae0d test(auth): exercise Firebase identity and loopback verification |
| 5c97f21 … 2697ebd | f437c90 test(ai): capture bounded Groq fixtures and semantic failures |
| e314a32 … 205076d | f1251d8 test(adapters): verify private R2 cleanup and Groq diagnostic controls |
| 9a9c38d … 0018cf8 | 7cd5033 test(vision): freeze image quality thresholds and holdout results |
| 8173391 … 95f7134 | 18aca49 feat(ai): bind fixture observations to publication context |
| 131369c … 777fe0d | 47be533 test(ai): score Vietnamese transcripts and freeze offline prompt candidates |
| eba0b12 … 491ce59 | 7ffd060 test(voice): reconcile human references and retain approved diagnostic results |
| 807638a … 6dc772b | 767a37e test(mobile): verify Android device probes and audio recovery |
| 7196354 … ba6ae8d | 799fb91 test(push): validate consent, delivery and Expo receipts on Android |
| a24673e … d1054c0 | 32e11b7 ci(sl00): gate simulator builds on PostgreSQL and Linux regression |
| 735f53f … c4fa436 | 8a3a851 test(ios): trace simulator startup and retain timeout evidence |
| 0419e41 … f38281c | ea0f6cf fix(ios): launch the development client directly and isolate emulator failure |
| a9ca956 … 94b73ca | 69681a5 test(ios): bound independent probes and preserve partial acceptance evidence |

The final milestone matches the source tree. The cleanup reference applies only reviewed documentation, ignore and template changes to the original checkpoint. The external review package records final commit and tree IDs, full graphs, path lists and the net diff against cached origin/main. External recording avoids self-referential hashes. Historical source IDs resolve through the original bundle.

## RC4 · Integration and rollback

[README](../README.md) labels the approved Figma demo. Keep the repo private. Before any publication, check history and credentials, personal metadata, evidence privacy, photo and icon rights, private links, team consent, demo scope, README, license decision and explicit owner authorization.

The new lineage requires a coordinated replacement to keep only curated history. Freeze writes and reconcile live main against 89daebdc0744e25ad9efe7a67041cb3c31d92778. Review open PRs, branch rules, tags and active clones. Any changed refs require reconciliation and new approval. Only after owner approval of the exact SHA and method, use a lease tied to the freshly verified main tip. Preserve old refs and tags. Coordinate fresh clones or reapply outstanding work from backed-up branches. A separately authorized rollback would restore the archived original main with a reverse lease against the reviewed current tip. Stop on intervening changes.

## RC5 · Verification and Implementation v1.1 delta

Windows isolated checkout. [Commands](Local_Runbook.md). Review text finalized after regression. Runtime inputs and evidence matched the original snapshot.

| Scope | Result |
|---|---|
| Offline frozen strict install, Prisma generate, build and mobile typecheck | PASS |
| Fixtures, AI mocks, process and failure paths | PASS 100/100 |
| Firebase CLI 16.0.1 Auth Emulator | PASS 4/4, shutdown logged |
| Local PostgreSQL, Prisma, worker and HTTP | PASS 3/3, second migration clean, worker ready, cluster stopped |
| Contracts and syntax | PASS 10 JSON files, 40 operations, local references, 44 JS scripts, 2 PowerShell, 2 Python, Bash, Compose and workflow YAML |
| Product acceptance | 70 UAC and 179 UI states NOT_RUN |
| B05.4 | [Historical Linux 25/25 and macOS FAIL](SL00_iOS_CI.md). Native builds, remote CI, EAS and live providers NOT_RUN in closeout. |

Targeted source scan covered 173 paths and 392 original history blobs. Additional historical path, token and encoded media checks found zero matches. Review actual billing when the dashboard updates. B05 estimate $7.438 of $8, attempts exhausted. Closeout incurred zero usage.

Consolidate the [contribution policy](../CONTRIBUTING.md), workspace layout, docs index, milestone checkpoints, immutable evidence identities, offline quality gate and [carry-over](SL00_Compatibility.md) into v1.1. The owner also approved these deltas:

- From SL01, extract UI strings to resources with Vietnamese fallback and locale-aware errors, labels, dates and money. Full bilingual coverage and a new dependency remain optional.
- SL10 / GATE 5 release readiness covers device and release builds, permission and configuration checks, store assets and privacy preparation, PDF report, PPTX slides, source, LaTeX and demo. Publication and spending require separate authorization.

RC-01 through RC-03 and RC-06 are ready for review. RC-04 awaits candidate and integration approval. RC-05 awaits GATE 0 and consolidated v1.1 acceptance.

## RC6 and RC7 · Revision 3

RC1–RC5 above describe the reviewed parent 0fa2828. New packages extend that lineage. See [standards and validation](Agent_Engineering_Standards.md) and the external RC7 handoff for final SHA, tree, changed paths, patch and verified bundle. Fresh-session behavior awaits review. RC4 integration safeguards remain in force.

Carry into Implementation v1.1 the [task map](README.md), scoped instructions, explicit skill fallback, [PR process](../CONTRIBUTING.md) and limits on evidence reuse. Preserve [E1–E6 criteria](SL00_Compatibility.md) at SL01, SL06, SL07, SL08, SL09 and SL10 respectively, plus RC5 localization and release readiness. Consolidation and GATE 0 require later owner decisions.
