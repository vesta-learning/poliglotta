# From the Kanban to a draft pull request

Use Node 24, Python 3.12 with Pillow, Git and the [build dependencies](docs/DEVELOPMENT.md). The queue is public. Reading it and testing a contribution locally require no account or API key. The admin agent API is separate from Git contributions.

## Start with one task

Fork vesta-learning/poliglotta on GitHub. Replace YOUR_HANDLE with your GitHub login. The fork is your writable remote, called origin.

```sh
git clone https://github.com/YOUR_HANDLE/poliglotta.git
cd poliglotta
git remote add upstream https://github.com/vesta-learning/poliglotta.git
npm run -s kanban -- next
```

Read [AGENTS.md](AGENTS.md). Use `npm run -s kanban` for the whole ready queue, or `npm run -s kanban -- grammar-a2` for one ID. These commands read [docs/kanban.json](docs/kanban.json) before dependency installation. The public build also exports [active tasks](https://poliglotta.org/roadmap/tasks.json).

Check open issues and PRs for the ID. A local status change cannot reserve a task globally. Skip claimed work. If GitHub is inaccessible, report that coordination is pending. With GitHub CLI signed in, the following commands check a sample task and start a branch. Substitute the selected ID throughout.

```sh
TASK=grammar-a2
gh search issues "$TASK" --repo vesta-learning/poliglotta --state open
gh search prs "$TASK" --repo vesta-learning/poliglotta --state open
git fetch upstream main
git switch -c "codex/$TASK" upstream/main
npm ci
```

## Prompt for a coding agent

> Read AGENTS.md and CONTRIBUTING.md. Run npm run -s kanban -- next. Check ownership and choose one unclaimed todo within your capabilities. Inspect its implementation and tests before editing. Implement the smallest complete change, add regression coverage, update the source task and run tracker:sync and verify. Report the task ID, changed files, evidence and remaining risks. Prepare an English Conventional Commit and a draft PR description. Stop before publishing unless explicitly authorized.

To delegate publication as well, specify the fork, upstream and base branch explicitly. For example, “I authorize pushing this task branch to my fork and opening a draft PR against vesta-learning/poliglotta main. Do not merge or deploy.”

For lesson and translation work, follow the [current workflow](docs/FLUSSO_EDITORIALE.md) and [review checklist](docs/REVISIONE_LEZIONI.md). The CLI lists pending propagation tasks first. Rebuild them with `npm run tracker:sync`. Commit the append-only revision file along with the tracker and scorecard. Never mark generated items done manually.

## Edit and verify

- For manual tasks, edit the assigned object in docs/kanban.json. Keep its stable ID. A new task needs a unique lowercase slug, area, title, notes with a checkable result, priority and status.
- Move verified completed objects to docs/kanban-archive.json with status done. Keep IDs stable. The tracker reads both files.
- Use todo for actionable work, in_progress for ongoing work, blocked with a concrete dependency, and done only after checking the result. Record evidence in the PR. Keep unfinished or unverified scope visible. Human editorial approval remains a separate step.
- Run the commands below. If a check fails, fix the problem or reopen the task and regenerate. Include docs/tracker.sqlite and docs/SCORECARD.md with tracker changes. Resolve conflicts in source files first and regenerate the binary. Never hand-edit generated files.
- Test UI changes at desktop and mobile widths, including RTL. For audio builds see [Development](docs/DEVELOPMENT.md). Stage only reviewed files and rerun the public audit after staging.

```sh
npm run tracker:sync
npm run verify
git diff --check
git add -p
git add docs/kanban.json docs/kanban-archive.json docs/tracker.sqlite docs/SCORECARD.md
git diff --cached --stat
npm run audit:public
```

## Publish only with authorization

Stage any reviewed new files explicitly. Use an English commit subject describing the actual change. Confirm the remotes before pushing. Use GitHub's web interface or an authenticated GitHub CLI. With the example branch above, after committing locally, run

```sh
git push -u origin "codex/$TASK"
gh pr create --draft --repo vesta-learning/poliglotta --base main --head "YOUR_HANDLE:codex/$TASK" --title "[$TASK] Describe the change" --body-file .github/pull_request_template.md --editor
```

Fill in the evidence before submitting. Without push access, provide the patch and PR text locally. A maintainer can request changes, approve and merge on GitHub. Approval alone does not merge. A merge to main triggers the release workflow, so contributors must never push directly to main.
