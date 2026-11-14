# Repo layout

This repo holds everything for **Drack Omni** (omnichannel ERP for Shopee, TikTok Shop and Tokopedia):

- **Root:** Android app (Kotlin, Jetpack Compose) with built-in demo data. Synced with Google AI Studio: keep the Gradle project at the root, keep AI Studio's build config (applicationId, SDKs, dependencies), and do not delete files AI Studio created, because AI Studio does not delete files when it pulls.
- **`web/`:** the web app (Next.js 16): landing page, login, dashboard. See `web/CLAUDE.md` and `web/AGENTS.md` before editing it; run npm commands inside `web/`.
- **`.claude/`:** Claude Code skills (ui-ux-pro-max, antislop) and agents (agency-agents).

Workflow: commit and push directly to `main` (no feature branches), as the owner asked.
