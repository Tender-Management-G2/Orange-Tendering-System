# AGENTS.md — repository rules for every agent

## Current workspace (owner update, 2026-11-28)

- Repository worktree: `C:\Users\user\Desktop\Orange\Projects\Orange-Tendering\Orange-Tendering-System-finalfinalVersion`
- Current integration and development branch: `WorkV8` (case-sensitive)
- Remote branch: `origin/WorkV8`
- Visual Studio solution: `Orange-Tendering-System.slnx` at the worktree root
- Web project: `Orange-Tendering-System/Orange-Tendering-System.csproj`
- Application URLs: `http://localhost:5254` and `https://localhost:7182`, as defined in `Orange-Tendering-System/Properties/launchSettings.json`

The owner confirmed `Orange-Tendering-System-finalfinalVersion` and `WorkV8` for this integration. When both match the Git checks below, proceed without asking for workspace confirmation. The sibling `Orange-Tendering-System-FinalVersion` and the older `C:\Users\user\Desktop\Orange-Tendering-System` worktree remain separate.

## Check before editing, building, committing, or pushing

```powershell
git rev-parse --show-toplevel   # expect the worktree path above
git branch --show-current       # expect WorkV8 unless the owner directed another branch
git status --short              # inspect existing local changes
git worktree list               # identify other active worktrees
```

If the root or branch differs from the intended task, stop and report it before writing. Do not silently switch branches or edit a different worktree. Preserve uncommitted changes already present. If another agent is actively editing the same worktree, coordinate before touching overlapping files.

## Working and publishing rules

- Build and test from this worktree. Keep test data isolated from the working application database.
- Commit only intended source and documentation. Never commit User Secrets, SMTP credentials, biometric data, OTP codes, personal settings, test databases, build output, `.codex-seed-run/`, or `node_modules`.
- Push changes to this branch with `git push origin WorkV8`. Never force-push. Push to another branch only when the owner explicitly requests it.
- Before integrating another branch, fetch its current remote head and compare the relevant files and rendered behavior. An ancestor relationship alone does not prove that later commits preserved a page or feature.
- Other worktrees and old copies remain independent. Do not reset, clean, delete, or overwrite them as part of WorkV8 work.

## Running the application

Use Visual Studio with `Orange-Tendering-System.slnx`, or from this worktree root:

```powershell
dotnet run --project Orange-Tendering-System/Orange-Tendering-System.csproj --launch-profile https
```

Check that ports 5254 and 7182 are available before starting another copy. `scripts/Run-WorkV2.ps1` still checks the obsolete path and `tariq22222`; do not use that script for WorkV8 unless it is updated separately.

## Project references

- Domain and workflow rules: `TenderingOrangeSystem.md` and root `docs/`.
- Authentication: `docs/BIOMETRIC_SIGNIN.md`.
- Workv5 historical integration sources, conflicts, file inventory, and the Evaluation Committee follow-up: `Orange-Tendering-System/docs/WORKV5_MERGE_REPORT.md`.
- Current report implementations: Amal analytics under `/Analytics`; Haya admin report pages under `/HayaAdminReports`.
