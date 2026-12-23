# 22: VeraFolio Project Migration

**What to build:** Apply the user's expanded naming decision across the entire repository. Use VeraFolio · 知隅 for the product, `verafolio` for code and commands, and `VERAFOLIO_*` for configuration. This supersedes the original naming constraints in #07 and #16. Existing installations, workspaces and backups must remain usable.

**Blocked by:** 17: VeraFolio · 知隅 Workbench Redesign

**Status:** ready-for-agent

## Acceptance Criteria

- [ ] Rename tracked directories and files, Python distributions, imports and entry points, Web and native packages, configuration, environment variables, scripts, containers, CI, examples, tests and fixtures. Regenerate affected lockfiles and verify locked installs. Coordinate the single `verafolio` CLI with #21.
- [ ] Refresh the bilingual README, repository instructions, specs, documentation, links and download names for [Koala-No/VeraFolio](https://github.com/Koala-No/VeraFolio). Distinguish the existing v0.1.0 binaries and their Hub requirement from the v0.2.0 workbench. Document how to update local commands and configuration without exposing secrets.
- [ ] Use VeraFolio names for new storage. Preserve existing Web, Windows, Android and Hub data, preferences, media, linked sources, device identity and sync history. Verify safe reopening and retry after interruption with synthetic data. Never overwrite a different existing destination, lose changes or silently start an empty workspace on migration failure.
- [ ] Export verified `.verafolio.zip` backups. Read existing `.openmind.zip` backups and sync records. Maintain SHA-256 verification, collision safeguards, space isolation, credential stripping and deterministic replay for both generations.
- [ ] Retain Android application ID `local.openmind.workbench` and the existing release signing identity for in-place upgrades. Keep the parent checkout directory, user files and external credentials untouched. Never access the user's private environment file. Use isolated profiles and synthetic inputs for checks.
- [ ] Audit tracked paths and contents case-insensitively. Document each unavoidable legacy reference, where it occurs and which upgrade or import would fail without it. Remove all other uses, including those in historical notes, while preserving the record of past decisions.
- [ ] Follow red-green TDD only at the five agreed seams. Keep all existing regressions, add migration and old-format coverage, and verify Python, cross-language fixtures, sandbox, Hub, standalone and dual-viewport Playwright workflows. Check native metadata and builds, with signed artifact upgrade verification in #15.
