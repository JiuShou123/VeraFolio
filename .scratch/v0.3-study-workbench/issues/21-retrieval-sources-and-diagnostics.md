# 21: Textbook Retrieval, Media Study, Linked Sources and Diagnostics

**What to build:** Help learners locate evidence in long books and recordings, keep linked materials current and check local readiness. Apply the [shared constraints](../spec.md). Use the DeepTutor modules below as read-only references.

**Integration baseline:** [Workbench redesign](../../v0.2-full-platform-upgrade/issues/17-verafolio-workbench-redesign.md). This issue is part of the [combined v0.3.0 release](../spec.md).

**Status:** resolved

## Acceptance Criteria

- [x] Following `pageindex/reasoning.py`, reason over a long textbook's table of contents before reading selected pages in detail. Cap page images and support text-only retrieval when images are unavailable or exceed the cap.
- [x] Run the Cross-Encoder in a separate `rerank_worker` process and reclaim it after 300 idle seconds. Preserve the original scores when dependencies are missing or the worker fails.
- [x] Bound the time spent on `query_rewrite` for pronoun resolution. Continue with the original query on timeout or failure. Record retrieval results and fallback behavior in the retrieval evaluation report.
- [x] Following `reading/ingestion.py` and `MediaReadingStage`, import Bilibili BV identifiers and b23.tv links, YouTube sources and local audio or video. Keep searchable subtitles synchronized with playback and auto-scroll to the active cue. Let learners take timestamped notes.
- [x] Verify quoted passages against normalized source text using the grounding rules in `_grounding`. Generate a two-speaker podcast script from selected materials with verifiable **Citation** links.
- [x] Following `audio_overview/pipeline.py`, use TTS and FFmpeg to produce downloadable review audio. If dependencies are missing, explain the limitation in **ReadinessMatrix** and keep script export available.
- [x] Following `github_source/sync` and `web_source/sync`, incrementally synchronize GitHub repositories and documentation site URLs every 24 hours by content hash. Reject path traversal, redact credentials from errors and persist `pending_index_rebuild` before deleting indexed content so a restart can recover.
- [x] Keep `knowledge_frontier` read-only. Search recent arXiv abstracts based on gaps in the current **Space**. Never import results automatically.
- [x] Following `deeptutor_cli/main.py` and `doctor.py`, provide `verafolio doctor [--online] [--format json]` with redacted diagnostics for local storage, ports, the Docker sandbox and model connectivity. Reserve online checks for `--online`.
- [x] `verafolio run <capability> "<msg>" --format json` streams pure NDJSON events on stdout, one valid JSON object per line with no banners or diagnostic text.
- [x] Test retrieval, ingestion, restart recovery, isolation, consent and degraded operation through the agreed seams. Check both CLI commands with synthetic inputs and inspect actual bilingual desktop and mobile captures, including transcript study and missing audio dependencies.

## Answer

先在有效目录中选页，再提取正文。字幕和播客有出处，关联资料可中断恢复，近期论文只读。诊断和逐行事件见[使用指南](../../../docs/v0.3-study-guide.md)。

## Comments

2026-12-24 · B 站外链按选定字幕定位并保留分集。本地播放与能提供时间的 YouTube 播放器支持自动跟随。[验收记录](../verification.md#sources)
