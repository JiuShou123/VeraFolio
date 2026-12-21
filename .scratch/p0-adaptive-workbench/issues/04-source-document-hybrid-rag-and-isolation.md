# 04: SourceDocument PDF Ingestion, ExcludedPage Hybrid RAG & Cascade Space Deletion

**What to build:** A student can import their own text-based chapter PDF or pasted study text into a **Space**, inspect file name, total pages, and any unparsed scan pages (with manual text-paste supplementation), edit the extracted chapter/**Topic** **Scope** draft, designate **ExcludedPage** numbers, retrieve exact page-grounded **Citation** passages via hybrid dense + lexical search (`pgvector` `1024`-dim + `jieba` `tsvector` RRF per `ADR-0002`), and permanently delete a **SourceDocument** or entire **Space** without affecting identically named materials in another **Space**.

**Blocked by:** 01: Curated Space Walking Skeleton, Chapter Walkthrough & Three-Pane Workbench

**Status:** ready-for-agent

- [ ] Importing a text PDF displays file name, page count, and editable **Scope**/**Topic** draft; pages lacking a text layer (scans) are explicitly listed and accept manual pasted text (`R02`, `T01`).
- [ ] Marking a page as an **ExcludedPage** guarantees zero chunks from that page are ever returned by hybrid retrieval or cited in explanations (`R02`, `T01`).
- [ ] Hybrid RRF retrieval across `1024`-dim vectors and `jieba`-tokenized full-text search accurately recalls passages containing mixed Chinese domain terms and symbolic formulas (such as `rear` and `(rear - front + N) mod N`) strictly within the active **Space** (`ADR-0002`, `T01`).
- [ ] Uploading identically named **SourceDocument** files into two separate **Space** workspaces and deleting one **Space** (or document) purges its raw text, vector/lexical index rows, and dependent records completely while leaving the other **Space** searchable and intact (`7.2`, `T08`), verified through Seam 2 and Seam 4.
