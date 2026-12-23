# 05: Image/Scan OCR & Vision Extraction, Source-Figure VisualPractice & Linked Local Folder Sync

**What to build:** Students can import `.png`, `.jpg`, `.webp` screenshots/photos and scanned PDF pages into a **Space** using either a local OCR/text fallback or an **OutboundConsent**-previewed multimodal Vision model, reviewing and editing the recognized prose and LaTeX formulas before indexing. Extracted or imported textbook figures and tables can power **VisualPractice** questions whose answer keys and pixel integrity (`SHA-256`) are verified against cited source text without leaking visible answer cues. On Windows desktop, students can also link a local study folder (such as `D:\Study` subdirectories or an Obsidian vault) to a **Space** so added, edited, and removed files synchronize incrementally by content hash.

**Blocked by:** 04: Observable Multi-Format Ingestion, Embedded Figure Extraction & Single-File Recovery

**Status:** ready-for-agent

- [ ] Importing `.png`/`.jpg`/`.webp` or scanned PDF pages runs local OCR fallback offline and offers multimodal Vision extraction only after displaying an **OutboundConsent** preview of the target provider and image payload (Seam 2 and Seam 4).
- [ ] Recognized text and LaTeX formulas open in an editable confirmation preview before final indexing so OCR slips never silently pollute **Citation** passages.
- [ ] **VisualPractice** cards bind to one or two verified **SourceDocument** figures (`SHA-256` hash checked), detect visible answer cues so cue-leaking pages count as guided reading rather than independent **MasteryEvidence**, and degrade cleanly to `ungraded` when source pixels change or lack verification (Seam 1 and Seam 2).
- [ ] Linking a local folder or Obsidian directory in Windows desktop mode scans non-hidden supported documents, skips `.obsidian` / system dotfiles, and incrementally indexes only added or hash-changed files on manual or scheduled refresh without duplicating unchanged records (Seam 2).
