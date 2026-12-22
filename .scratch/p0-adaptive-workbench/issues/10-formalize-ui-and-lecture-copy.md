# 10: Formalize UI Chrome Copy & Lecture Handout Style (`academic-humanizer` + `teach` × Diátaxis)

**What to build:** Replace overly colloquial Chinese interface labels and story-like sample lecture prose with a calm, formal academic-engineering voice across two clear layers, without altering any behavior, formulas, numeric values, page citations, or canonical `GLOSSARY.md` terms:
1. **Frontend UI chrome (`web/src/*.tsx`)** — apply `academic-humanizer` (neutral, concise, precise Chinese product UI prose; remove colloquial phrasing such as `这一步怎么来的？`, `我会，跳过`, `待写`, and wordy helper hints; keep every status text-paired and every accessibility label accurate).
2. **Curated sample handouts & AI tutoring prompt (`openmind/curated.py`, `openmind/tutor.py`)** — apply `teach` (Tufte concise working-memory cards, strict Fluency vs. Storage separation) + Diátaxis (separate definitions/conventions from derivations) + `academic-humanizer` (neutral textbook prose, zero elementary analogies like `想象一摞书和一列等车的人`, zero repetition of what the interactive diagram already shows). Update `OpenAICompatibleLLM.stream` system instructions in `openmind/tutor.py` so live AI explanations follow the same concise textbook discipline.

**Blocked by:** 09: Editorial Three-Pane Workbench Redesign (Variant A)

**Status:** ready-for-agent

**Context pointers:**
- `AGENTS.md`, `GLOSSARY.md`, `DESIGN.md`
- Local skills: `~/.codex/skills/academic-humanizer/SKILL.md`, `~/.codex/skills/teach/SKILL.md`, `~/.codex/skills/ponytail/SKILL.md`
- Target files: `web/src/*.tsx`, `openmind/curated.py`, `openmind/tutor.py`, plus matching literal-string test selectors in `tests/**` and `web/tests/**`.

- [ ] Every frontend UI label, button, tooltip, and empty-state prompt in `web/src/*.tsx` uses concise, formal academic/engineering Chinese with zero AI filler, zero em-dashes, and zero colloquialisms, while preserving `GLOSSARY.md` domain terms and accessible names.
- [ ] All four curated cards, derivation steps, diagram captions/notes, and question explanations in `openmind/curated.py` follow formal textbook register (definition/convention -> invariant/formula -> boundary condition), eliminating childhood analogies and diagram-text duplication while keeping every formula, number, option key, and `Citation` verbatim.
- [ ] `OpenAICompatibleLLM.stream` in `openmind/tutor.py` instructs the model to reply in neutral, concise, citation-bound academic Chinese without storytelling filler.
- [ ] Affected literal-string assertions in `tests/**` and `web/tests/**` are synced to the updated wording without removing or weakening any behavioral assertion.
- [ ] Full isolated verification passes cleanly: `uv run --locked scripts/check.py` (both `backend` and `web` across `1440×900` and `360×800`).
