# Contributing to TraVi

## Branches and review

From SL01 after GATE 0, reconcile fresh owner-approved main. Preserve unrelated work. Branch per approved slice or module, e.g. `feat/sl01-identity-context`, `fix/<module>-<issue>` or `chore/<purpose>`. Checkpoint milestones, handoffs and blockers.

Use English `type(scope): imperative summary`. Allowed types are feat, fix, refactor, test, docs, chore, ci, build and perf. Example: `test(context): cover stale revisions and owner isolation`. Group one reversible change with its related tests and docs. Include slice, UAC, rationale and real test evidence in the body or PR. Squash only private untested noise when safe. Retain meaningful commits and exact tested SHAs. Never rewrite shared or tested history during normal development.

Inspect the diff, migrations, lockfile and outgoing history. Run [local checks](docs/Local_Runbook.md). With publication and PR authorization push only the topic branch and open a real PR to main using the [template](.github/PULL_REQUEST_TEMPLATE.md). Use draft mode while work continues if authorized. Mark ready with exact HEAD and actual evidence.

The owner reviews scope, contracts, UAC, UI, security, failures and remaining risks. Re-review any changed HEAD or diff. The author cannot self-approve. If the owner account authored the PR, record manual owner review and obtain an eligible independent reviewer where formal approval is required. Never bypass rules. An eligible integrator may merge through the PR without another prompt when the owner explicitly authorizes conditional integration of the reviewed candidate. No direct main push. Reconcile main after merge, update the checkpoint and wait for the next slice decision.

Record the approved SHA, runtime evidence and any explicitly allowed documentation-only delta. Before push and again before merge verify base, head, private visibility, permissions, workflow triggers, included capacity and active zero-spend controls. Stop for scope changes or unverifiable cost. Require a genuine successful pre-merge CI run for the exact head and current base (or verified merge ref), all required reviews/checks and no conflict. Never substitute a skipped run, local tests or owner consent for required checks. Do not bypass policies or exceed the authorized runner budget. Reconcile ambiguous results before any repeat action. Verify the merged PR, remote main and tree equivalence, preserve refs and record postchecks externally. Sync clean local main only by safe fast-forward. Rollback requires a separately authorized revert PR.

Branch protection availability and reviewer rights are unverified offline. Consider PR requirements only with eligible reviewers and runnable zero-cost checks. Keep the manual workflow optional and unchanged.

## One-time SL00 exception

The unrelated curated lineage requires the [separate integration and rollback plan](docs/Repository_Closeout.md#rc4--integration-and-rollback). Preserve original refs and bundles. No simulated PR or history replacement under normal workflow authority.

## Acceptance

Use fixture mode by default. Keep credentials and raw personal data outside Git. Record sanitized evidence with its actual source, scope and status. Preserve failed observations. Any external service use, spending, remote publication, workflow dispatch, release or change to permissions requires explicit authorization. B05 is closed. Carry-over E1–E6 retains the original acceptance criteria.
