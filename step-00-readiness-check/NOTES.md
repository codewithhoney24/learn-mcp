# Step 00 notes: Are You Ready? Readiness Check

## Summary

Readiness check started for Step 00 (not graded). This file records setup progress and check status for the seven readiness skills. **No command outputs, screenshots, or test results are recorded in this file yet, so no check is marked passed.** Items below are pending until there is clear evidence.

## Topics covered (from Step 00)

1. **Git and GitHub** - fork/clone in GitHub Desktop, read diffs, commit, tag (`step-00-done`), push.
2. **The terminal** - run commands, read output/errors, understand environment variables.
3. **Reading TypeScript** - read function signatures, Zod validation, `async`/`await`, error handling.
4. **HTTP, JSON and APIs** - request/response parts, status codes, JSON bodies, `Authorization: Bearer`.
5. **SQL basics** - `SELECT`, `WHERE`, `JOIN`, `GROUP BY`, primary/foreign keys.
6. **Keeping secrets safe** - `.dev.vars`, `cf workers secrets update`, `.gitignore`, key rotation if leaked.
7. **Working with Claude in a Claude project** - project setup, plan before acting, permissions, "never commit/push" rule, using skills.

## Tool versions (evidence required)

No version command output is recorded in this file.

| Tool | Version | Evidence / Notes |
| --- | --- | --- |
| Node.js (24.22.1+ required) | Pending | No `node --version` output recorded |
| npm | Pending | No `npm --version` output recorded |
| git | Pending | No `git --version` output recorded |
| cf (Cloudflare CLI) | Pending | No `npx cf --version` output recorded |

## Check status (evidence-based)

| Check | Status | Evidence recorded in this file | What I read |
| --- | --- | --- | --- |
| 1. Git and GitHub | Pending | None. No evidence of fork/clone in GitHub Desktop, diff review, commit, `step-00-done` tag, or push to fork. |  |
| 2. The terminal | Pending | None. No terminal command outputs or environment-variable test result recorded. |  |
| 3. Reading TypeScript | Pending | None. No answers recorded for the `checkStock` questions. |  |
| 4. HTTP, JSON and APIs | Pending | None. No `curl`/HTTP response evidence or status-code answers recorded. |  |
| 5. SQL basics | Pending | None. No SQL result prediction/answer recorded. |  |
| 6. Keeping secrets safe | Pending | None. No `.gitignore`/secrets-handling answers or leak-response evidence recorded. |  |
| 7. Working with Claude in a Claude project | Pending | None. No Claude project setup evidence, permission/plan evidence, skill-use evidence, or "no self-commit" evidence recorded. Using OpenCode is not evidence of completing the Claude project check. |  |

## Setup/instructions (not completed tests)

These are instructions from Step 00. They are not marked complete unless evidence is recorded.

- [ ] Fork this repo and clone the fork locally with GitHub Desktop.
- [ ] Set up a Claude project with the local `learn-mcp` folder and GitHub fork.
- [ ] Add project instructions telling Claude never to commit or push.
- [ ] Add bootcamp skills (`build-mcp-server`, `build-mcp-app`, `build-mcpb`, `work-checker`, `practice-questions`) to the Claude account.
- [ ] Confirm which bootcamp skills are available in the Claude project/thread.
- [ ] Run work-checker and practice-questions self-tests (record results).

## Tests still pending (require clear evidence)

- [ ] **Check 1 (Git/GitHub):** In GitHub Desktop, review `NOTES.md` diff, commit to `main` (`step-00: readiness check`), create tag `step-00-done`, push origin; confirm commit and tag appear on the fork.
- [ ] **Check 2 (Terminal):** Record outputs for `node --version`, `npm --version`, `git --version`, `npx cf --version`; record env-var test (`STOCKROOM_ENV`) and explain why a new terminal loses it.
- [ ] **Check 3 (TypeScript):** Answer the three `checkStock` questions (2.5 quantity case, why `await` before `fetch`, 404 response case).
- [ ] **Check 4 (HTTP/JSON/APIs):** Record `curl` evidence (status code, `content-type`, `default_branch`) and expected status for a missing repo.
- [ ] **Check 5 (SQL):** Record the predicted query result and reasoning (including why Lahore Traders does not appear).
- [ ] **Check 6 (Secrets):** Record where `.dev.vars` is ignored, where `NEON_URL` is read locally vs production, and the first action after pushing a real key.
- [ ] **Check 7 (Claude project):** Record evidence of Claude project setup, plan-before-acting, permission approve/refuse, `build-mcp-server` skill use, permission/account check, and no Claude-made commit. (OpenCode use does not satisfy this check.)
- [ ] For any failed check, read the linked lessons/docs, retake the test, and record what was read plus the new result.
- [ ] Write reflection in my own words (learned / hard + how I got past it / what I will learn next).

## Reflection

- What I learned: Pending
- What was hard, and how I got past it: Pending
- What I will learn next on my own: Pending
