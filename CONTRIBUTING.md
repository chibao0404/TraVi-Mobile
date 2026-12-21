# Contributing to TraVi

## Branches and review

Start each approved slice from the owner-accepted main on a topic branch such as `feat/sl01-identity-context`. Use `fix/...` for isolated defects and `chore/sl00-repo-closeout` for this review. Keep recovery notes locally. Update CHECKPOINT.md at a milestone, handoff or real blocker.

Use English `type(scope): imperative summary`. Allowed types are feat, fix, refactor, test, docs, chore, ci, build and perf. Example: `test(context): cover stale revisions and owner isolation`. Group one reversible change with its related tests and docs. Include slice, UAC, rationale and real test evidence in the body or PR. Squash noisy intermediate commits and preserve independent logical changes on larger slices.

Review the staged diff, run the relevant [local checks](docs/Local_Runbook.md), inspect lockfile and migration changes and scan outgoing history. Submit a diff or PR listing affected contracts, tests, known failures and rollback. Owner approval precedes integration. Preserve reviewed SHA references and never amend published test sources or rewrite shared history without specific approval.

## Acceptance

Use fixture mode by default. Keep credentials and raw personal data outside Git. Record sanitized evidence with its actual source, scope and status. Preserve failed observations. Any external service use, spending, remote publication, workflow dispatch, release or change to permissions requires explicit authorization. B05 is closed. Carry-over E1–E6 retains the original acceptance criteria.
