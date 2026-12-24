import base64
import hashlib
import json
from uuid import UUID, uuid4
from zipfile import ZipFile

import pymupdf
import pytest
from httpx import ASGITransport, AsyncClient, MockTransport, Response

from course import CURATED_ID, create_app
from verafolio.vault import (
    ConsentRequired,
    InvalidMaterial,
    OpenAICompatibleEmbedder,
    OutboundConsent,
)
from scripts.ingestion_fixtures import generate


@pytest.fixture
async def app(database_url):
    app = create_app(database_url)
    async with app.router.lifespan_context(app):
        yield app


@pytest.fixture
def vault(app):
    return app.state.vault


async def test_pasted_paragraphs_have_page_numbers_and_a_scope_draft(vault):
    document = await vault.ingest(
        CURATED_ID, "讲义.txt", "第三章 栈与队列\n后进先出\n\n循环队列\n保留空位"
    )
    assert document.name == "讲义.txt"
    assert document.chapter == "第三章 栈与队列"
    assert document.topics == ["后进先出", "循环队列"]
    assert document.page_count == 2
    assert document.scan_pages == document.excluded_pages == []
    assert await vault.documents(CURATED_ID) == [document]


async def test_conflicting_rear_definitions_cite_the_exact_passages_without_retrieval_limits(vault):
    first = await vault.ingest(CURATED_ID, "教材", "前言\n\n定义\nrear 指向队尾元素。\n参见图二")
    await vault.ingest(CURATED_ID, "习题", "rear 不指向下一个空位。\nrear 指向下一空位吗？")
    assert await vault.convention_conflict(CURATED_ID) is None
    second = await vault.ingest(
        CURATED_ID, "讲义", "rear = 0\n\n" * 6 + "队尾指针 REAR 指向队尾元素的下一位置。"
    )
    conflict = await vault.convention_conflict(CURATED_ID)
    assert conflict.active is None
    assert (conflict.tail.document_id, conflict.tail.page, conflict.tail.passage) == (
        first.id,
        2,
        "rear 指向队尾元素。",
    )
    assert conflict.tail.page_text == "定义\nrear 指向队尾元素。\n参见图二"
    assert (
        conflict.next_slot.document_id,
        conflict.next_slot.page,
        conflict.next_slot.passage,
    ) == (second.id, 7, "队尾指针 REAR 指向队尾元素的下一位置。")


async def test_active_convention_is_space_specific_and_requires_two_live_citations(app, vault):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.post("/api/spaces", json={"subject": "408", "chapter": "复习"})
    other = UUID(response.json()["id"])
    for space in (CURATED_ID, other):
        await vault.ingest(space, "教材", "rear 指向队尾")
        assert await vault.convention_conflict(space) is None
        with pytest.raises(InvalidMaterial):
            await vault.choose_convention(space, "tail")
        await vault.ingest(space, "笔记", "rear 指向下一个空位")
    await vault.choose_convention(CURATED_ID, "tail")
    assert (await vault.convention_conflict(CURATED_ID)).active == "tail"
    assert (await vault.convention_conflict(other)).active is None
    await vault.choose_convention(CURATED_ID, "next_slot")
    assert (await vault.convention_conflict(CURATED_ID)).active == "next_slot"
    with pytest.raises(InvalidMaterial):
        await vault.choose_convention(other, "front")
    await vault.delete_space(CURATED_ID)
    assert await vault.convention_conflict(CURATED_ID) is None
    assert (await vault.convention_conflict(other)).active is None


async def test_adding_agreeing_sources_does_not_change_the_chosen_pair_or_its_graded_convention(
    vault,
):
    await vault.ingest(CURATED_ID, "B", "rear 指向队尾元素")
    await vault.ingest(CURATED_ID, "C", "rear 指向下一写入位")
    await vault.choose_convention(CURATED_ID, "tail")
    locked = await vault.convention_conflict(CURATED_ID)
    await vault.ingest(CURATED_ID, "A", "rear 指向尾元素")
    assert await vault.convention_conflict(CURATED_ID) == locked


async def test_only_explicit_rear_definitions_form_conflicts_even_in_long_or_wrapped_prose(vault):
    await vault.ingest(CURATED_ID, "提问", "rear 指向队尾还是下一个空位？\nrear 不指向尾元素。")
    await vault.ingest(CURATED_ID, "甲", "循环队列。rear 指向下一次写入的空位。余下为例题。")
    assert await vault.convention_conflict(CURATED_ID) is None
    await vault.ingest(CURATED_ID, "乙", "队尾指针 rear 指向队尾\n元素。")
    conflict = await vault.convention_conflict(CURATED_ID)
    assert conflict.tail.passage == "队尾指针 rear 指向队尾\n元素。"
    assert conflict.next_slot.passage == "rear 指向下一次写入的空位。"
    assert conflict.next_slot.passage in conflict.next_slot.page_text


@pytest.mark.parametrize(
    "definition",
    [
        "约定数组长度为 8，留一个空位，front 指向队头，rear 指向下次写入位置。",
        "rear 指向下一个空位.",
    ],
)
async def test_rear_definitions_accept_the_sample_wording_and_ascii_period(vault, definition):
    await vault.ingest(CURATED_ID, "甲", "rear 指向队尾元素。")
    await vault.ingest(CURATED_ID, "乙", definition)
    conflict = await vault.convention_conflict(CURATED_ID)
    assert conflict is not None and conflict.active is None
    assert conflict.next_slot.passage == definition


async def test_excluding_or_deleting_a_conflict_source_revokes_its_choice_and_citations(vault):
    await vault.ingest(CURATED_ID, "笔记", "rear 指向下一写入位")
    scan = await vault.ingest(CURATED_ID, "教材", lecture_pdf())
    await vault.revise(CURATED_ID, scan.id, "队列", [], [2])
    await vault.supplement(CURATED_ID, scan.id, 2, "rear 指向最后一个元素")
    assert await vault.convention_conflict(CURATED_ID) is None
    await vault.revise(CURATED_ID, scan.id, "队列", [], [])
    await vault.choose_convention(CURATED_ID, "tail")
    await vault.revise(CURATED_ID, scan.id, "队列", [], [2])
    assert await vault.convention_conflict(CURATED_ID) is None
    await vault.revise(CURATED_ID, scan.id, "队列", [], [])
    assert (await vault.convention_conflict(CURATED_ID)).active is None
    await vault.choose_convention(CURATED_ID, "next_slot")
    await vault.delete_document(CURATED_ID, scan.id)
    assert await vault.convention_conflict(CURATED_ID) is None
    with pytest.raises(InvalidMaterial):
        await vault.choose_convention(CURATED_ID, "tail")


def lecture_pdf():
    with pymupdf.open() as pdf:
        pdf.new_page().insert_text((40, 50), "Queues\nFIFO")
        pdf.new_page().draw_rect((10, 10, 100, 100))
        pdf.new_page().insert_text((40, 50), "Length\n(rear - front + N) mod N")
        return pdf.tobytes()


async def test_pdf_keeps_the_original_page_numbers_across_unparsed_scans(vault):
    document = await vault.ingest(CURATED_ID, "讲义.pdf", lecture_pdf())
    assert document.page_count == 3
    assert document.scan_pages == [2]
    assert document.chapter == "Queues"
    assert document.topics == ["FIFO", "Length"]
    assert await vault.documents(CURATED_ID) == [document]


async def test_image_only_pdf_accepts_a_supplement_once_without_overwriting_text(vault):
    with pymupdf.open() as pdf:
        pdf.new_page()
        document = await vault.ingest(CURATED_ID, "例题.pdf", pdf.tobytes())
    assert document.chapter == "例题"
    assert document.topics == []
    assert document.scan_pages == [1]
    await vault.supplement(CURATED_ID, document.id, 1, "队满条件")
    assert (await vault.documents(CURATED_ID))[0].scan_pages == []
    for invalid in [1, 2]:
        with pytest.raises(ValueError):
            await vault.supplement(CURATED_ID, document.id, invalid, "误覆盖")


async def test_rejected_imports_and_blank_supplements_leave_the_manifest_intact(vault):
    for invalid in (b"", b"not a pdf", b"%PDF-truncated", " \n ", "a\x00b"):
        with pytest.raises(ValueError):
            await vault.ingest(CURATED_ID, "资料", invalid)
    document = await vault.ingest(CURATED_ID, "讲义.pdf", lecture_pdf())
    with pytest.raises(ValueError):
        await vault.supplement(CURATED_ID, document.id, 2, "  ")
    assert await vault.documents(CURATED_ID) == [document]


async def test_scope_edits_and_page_exclusions_are_atomic_and_bound_to_the_document(vault):
    document = await vault.ingest(CURATED_ID, "讲义.pdf", lecture_pdf())
    await vault.revise(CURATED_ID, document.id, "队列", ["判满", "回绕"], [3, 1])
    for invalid in [[0], [4], [-2], [True]]:
        with pytest.raises(ValueError):
            await vault.revise(CURATED_ID, document.id, "错误章节", [], invalid)
    (updated,) = await vault.documents(CURATED_ID)
    assert updated.chapter == "队列"
    assert updated.topics == ["判满", "回绕"]
    assert updated.excluded_pages == [1, 3]
    assert updated.scan_pages == [2]


async def test_chinese_formula_search_returns_the_exact_passage_and_its_page(vault):
    text = "循环队列判满\n(rear + 1) mod N = front\n\n队列长度\n循环队列中队长为 (rear - front + N) mod N。"
    document = await vault.ingest(CURATED_ID, "指针.txt", text)
    hits = await vault.search(CURATED_ID, "循环队列队长 (rear − front + N) mod N")
    assert hits[0].document_id == document.id
    assert hits[0].document == "指针.txt"
    assert hits[0].page == 2
    assert hits[0].passage == "循环队列中队长为 (rear - front + N) mod N。"
    assert hits[0].page_text == "队列长度\n循环队列中队长为 (rear - front + N) mod N。"
    assert await vault.search(CURATED_ID, "牛顿莱布尼茨公式") == []


async def test_long_paragraph_keeps_a_formula_crossing_a_passage_boundary_intact(vault):
    formula = "循环队列长度为 (rear - front + N) mod N。"
    paragraph = "本节讨论队列。" * 113 + formula + "继续。" * 120
    await vault.ingest(CURATED_ID, "长段落", paragraph)
    (hit,) = await vault.search(CURATED_ID, "(rear - front + N) mod N")
    assert formula in hit.passage
    assert hit.passage in paragraph
    assert hit.page_text == paragraph


async def test_exclusion_applies_before_ranking_and_to_supplements_but_not_other_documents(vault):
    scan = await vault.ingest(CURATED_ID, "讲义.pdf", lecture_pdf())
    await vault.revise(CURATED_ID, scan.id, "循环队列", [], [2, 3])
    await vault.supplement(CURATED_ID, scan.id, 2, "rear\n" * 60)
    other = await vault.ingest(CURATED_ID, "讲义.pdf", "定义\n\nrear 指向队尾元素")
    hits = await vault.search(CURATED_ID, "rear")
    assert [(hit.document_id, hit.page, hit.passage) for hit in hits] == [
        (other.id, 2, "rear 指向队尾元素")
    ]
    await vault.revise(CURATED_ID, scan.id, "循环队列", [], [3])
    assert {hit.document_id for hit in await vault.search(CURATED_ID, "rear")} == {
        scan.id,
        other.id,
    }
    await vault.delete_document(CURATED_ID, other.id)
    await vault.revise(CURATED_ID, scan.id, "循环队列", [], [2, 3])
    assert await vault.search(CURATED_ID, "rear") == []
    assert await vault.documents(CURATED_ID) == [
        scan.model_copy(
            update={
                "scan_pages": [],
                "excluded_pages": [2, 3],
                "chapter": "循环队列",
                "topics": [],
            }
        )
    ]


async def test_same_named_files_in_different_spaces_remain_isolated_through_deletion(app, vault):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.post("/api/spaces", json={"subject": "数学一", "chapter": "极限"})
    other = UUID(response.json()["id"])
    a = await vault.ingest(CURATED_ID, "讲义.pdf", lecture_pdf())
    b = await vault.ingest(other, "讲义.pdf", lecture_pdf())
    for space, document in [(CURATED_ID, a), (other, b)]:
        (hit,) = await vault.search(space, "rear")
        assert hit.document_id == document.id
    with pytest.raises(LookupError):
        await vault.delete_document(other, a.id)
    with pytest.raises(ValueError):
        await vault.revise(other, a.id, "串课", [], [1])
    with pytest.raises(ValueError):
        await vault.supplement(other, a.id, 2, "串课")
    assert await vault.documents(CURATED_ID) == [a]
    await vault.delete_space(other)
    assert await vault.documents(other) == []
    assert await vault.search(other, "rear") == []
    with pytest.raises(LookupError):
        await vault.ingest(other, "讲义.pdf", lecture_pdf())
    assert await vault.documents(CURATED_ID) == [a]
    assert (await vault.search(CURATED_ID, "rear"))[0].document_id == a.id


async def test_remote_embeddings_require_the_previewed_space_provider_and_exact_passages(
    database_url,
):
    def provider(request):
        body = json.loads(request.content)
        assert request.url == "https://provider.test/v1/embeddings"
        assert body == {"input": ["队列", "rear"], "model": "test-model", "dimensions": 1024}
        return Response(
            200,
            json={
                "data": [
                    {"index": 1, "embedding": [0.0, 1.0] + [0.0] * 1022},
                    {"index": 0, "embedding": [1.0] + [0.0] * 1023},
                ]
            },
        )

    async with AsyncClient(
        base_url="https://provider.test/v1/", transport=MockTransport(provider)
    ) as http:
        app = create_app(database_url, embedder=OpenAICompatibleEmbedder(http, "test-model"))
        async with app.router.lifespan_context(app):
            vault = app.state.vault
            expected = OutboundConsent(
                CURATED_ID, "https://provider.test/v1/", "test-model", ("队列", "rear")
            )
            for denied in [
                None,
                OutboundConsent(uuid4(), expected.provider, expected.model, expected.passages),
                OutboundConsent(
                    CURATED_ID, "https://other.test/", expected.model, expected.passages
                ),
                OutboundConsent(CURATED_ID, expected.provider, expected.model, ("队列",)),
            ]:
                with pytest.raises(ConsentRequired) as error:
                    await vault.ingest(CURATED_ID, "讲义", "队列\nrear", consent=denied)
                assert error.value.preview == expected
            assert await vault.documents(CURATED_ID) == []
            doc = await vault.ingest(CURATED_ID, "讲义", "队列\nrear", consent=expected)
            assert await vault.documents(CURATED_ID) == [doc]
            with pytest.raises(ConsentRequired) as error:
                await vault.search(CURATED_ID, "队长", consent=expected)
            assert error.value.preview.passages == ("队长",)


async def test_malformed_vectors_never_commit_partial_materials(database_url):
    provider = "https://provider.test/v1/"
    consent = OutboundConsent(CURATED_ID, provider, "test-model", ("保密讲义",))
    for data in [
        [{"index": 0, "embedding": [1]}],
        [{"index": 1, "embedding": [1] * 1024}],
        [{"index": 0, "embedding": ["1"] * 1024}],
        [],
    ]:
        transport = MockTransport(lambda request, rows=data: Response(200, json={"data": rows}))
        async with AsyncClient(base_url=provider, transport=transport) as http:
            app = create_app(database_url, embedder=OpenAICompatibleEmbedder(http, consent.model))
            async with app.router.lifespan_context(app):
                vault = app.state.vault
                with pytest.raises(InvalidMaterial, match="向量"):
                    await vault.ingest(CURATED_ID, "私人讲义", "保密讲义", consent=consent)
                assert await vault.documents(CURATED_ID) == []


async def test_rank_fusion_combines_lexical_and_dense_candidates_inside_live_spaces(database_url):
    def provider(request):
        vectors = {
            "rear rear rear": [0, 1],
            "rear 位置": [0.8, 0.6],
            "尾指针": [1, 0],
            "rear": [1, 0],
        }
        return Response(
            200,
            json={
                "data": [
                    {"index": i, "embedding": vectors[body] + [0] * 1022}
                    for i, body in enumerate(json.loads(request.content)["input"])
                ][::-1]
            },
        )

    url = "https://provider.test/v1/"
    async with AsyncClient(base_url=url, transport=MockTransport(provider)) as http:
        app = create_app(database_url, embedder=OpenAICompatibleEmbedder(http, "test-model"))
        async with app.router.lifespan_context(app):
            vault = app.state.vault
            consent = OutboundConsent(
                CURATED_ID, url, "test-model", ("rear rear rear", "rear 位置", "尾指针")
            )
            await vault.ingest(CURATED_ID, "讲义", "\n\n".join(consent.passages), consent=consent)
            approved = OutboundConsent(CURATED_ID, url, "test-model", ("rear",))
            hits = await vault.search(CURATED_ID, "rear", consent=approved)
            assert hits[0].passage == "rear 位置"
            assert {hit.page for hit in hits} == {1, 2, 3}
            await vault.delete_space(CURATED_ID)
            assert await vault.search(CURATED_ID, "已删除的空间") == []


def test_retrieval_evaluation_counts_distinct_relevant_passages_and_full_first_rank():
    from verafolio.vault import evaluate_retrieval

    golden = {"formula": {"a", "b"}, "proof": {"c"}, "absent": {"d"}}
    results = {"formula": ["a", "a", "b"], "proof": ["x", "y", "c"], "absent": []}
    metrics = evaluate_retrieval(golden, results, k=2)
    assert metrics["Recall@2"] == pytest.approx(1 / 6)
    assert metrics["MRR"] == pytest.approx(4 / 9)
    with pytest.raises(ValueError):
        evaluate_retrieval(golden, results, k=0)


async def test_workspace_manifest_lists_every_source_including_scans_outside_top_k(vault):
    scan = await vault.ingest(CURATED_ID, "Z.pdf", lecture_pdf())
    for i in range(6):
        await vault.ingest(CURATED_ID, str(i), "Alpha")
    manifest = await vault.manifest(CURATED_ID)
    assert manifest["count"] == 7
    assert manifest["documents"][-1] == {
        "name": "Z.pdf",
        "units": 3,
        "scan_pages": [2],
        "parse_status": "partial",
    }
    assert manifest["index_health"] == "ready"
    assert manifest["active"]["backend"] == "pgvector"
    assert manifest["active"]["provider"] == "local"
    await vault.supplement(CURATED_ID, scan.id, 2, "Beta")
    assert (await vault.manifest(CURATED_ID))["documents"][-1]["parse_status"] == "ok"
    await vault.delete_document(CURATED_ID, scan.id)
    assert (await vault.manifest(CURATED_ID))["count"] == 6


async def test_uploaded_files_omit_local_directories_but_pasted_titles_stay_literal(vault):
    folder = uuid4().hex
    for name in (
        "\\".join(["Z:", folder, "Ocean.md"]),
        "\\".join(["", "", folder, "Notes", "Ocean.md"]),
        "/".join(["", folder, "Ocean.md"]),
        "/".join(["file:", "", "", folder, "Ocean.md"]),
        "/".join(["file:", "", "", "%5C".join(["Z:", folder, "Ocean.md"])]),
    ):
        doc = await vault.ingest(CURATED_ID, name, b"Moon")
        citation = await vault.page(CURATED_ID, doc.id, 1)
        assert doc.name == citation.document == "Ocean.md"
    assert folder not in str(await vault.manifest(CURATED_ID))
    title = "/".join(["", folder, "Ocean.md"])
    pasted = await vault.ingest(CURATED_ID, title, title)
    page = await vault.page(CURATED_ID, pasted.id, 1)
    assert page.document == page.page_text == title


async def test_legacy_pdf_labels_are_private_in_the_inventory_and_citations(vault, database_url):
    import psycopg

    upload = await vault.ingest(CURATED_ID, "Queues.pdf", lecture_pdf())
    # A pre-upgrade upload can have the directory embedded in its stored filename.
    with psycopg.connect(database_url) as db:
        db.execute(
            "UPDATE source_documents SET name=%s WHERE space_id=%s AND id=%s",
            ("/".join(["", uuid4().hex, upload.name]), CURATED_ID, upload.id),
        )
    assert await vault.documents(CURATED_ID) == [upload]
    assert (await vault.page(CURATED_ID, upload.id, 1)).document == upload.name
    assert (await vault.search(CURATED_ID, "Queues"))[0].document == upload.name


async def test_local_recording_uses_its_filename_for_chapter_and_transcript(client):
    name = "\\".join(["Z:", uuid4().hex, "Ocean.mp4"])
    root = f"/api/spaces/{CURATED_ID}"
    media = dict(name=name, source="local", start=0, cues=[dict(start=0, end=3, text="Tides")])
    response = await client.post(
        root + "/media", data={"media": json.dumps(media)}, files={"file": ("Ocean.mp4", b"test")}
    )
    assert response.status_code == 201
    doc = response.json()
    transcript = (await client.get(root + "/documents/" + doc["id"] + "/media")).json()
    assert doc["name"] == doc["chapter"] == transcript["name"] == "Ocean.mp4"


async def test_markdown_keeps_page_labels_and_index_counts_on_readback(vault):
    doc = await vault.ingest(CURATED_ID, "Coast.MD", b"Tides\nCurrent\n\nMoon")
    assert doc.unit_labels == ["Page 1", "Page 2"]
    assert doc.indexed_chunks == 3
    assert doc.figure_count == 0
    assert await vault.documents(CURATED_ID) == [doc]
    (hit,) = await vault.search(CURATED_ID, "Moon")
    assert (hit.label, hit.figure_hashes) == ("Page 2", [])


async def test_markdown_keeps_headings_with_prose_and_exact_page_text(vault):
    pages = [
        "# 海岸 🌊\r\n \r\n## Tides\r\n\r\nMoon and ocean",
        "Current",
        "# Alone",
        "Next",
        "#literal",
        "### End",
    ]
    text = "\n\n".join(pages[:3]) + "\f" + "\n\n".join(pages[3:])
    doc = await vault.ingest(CURATED_ID, "Coast.MD", text.encode("utf-8-sig"))
    assert doc.page_count == 6
    for n, expected in enumerate(pages, 1):
        page = await vault.page(CURATED_ID, doc.id, n)
        assert (page.label, page.page_text) == (f"Page {n}", expected)


async def test_markdown_keeps_blank_lines_and_literal_headings_in_code(vault):
    code = "# Notes\n\n```py\n# comment\n\nprint('**literal**')\n```"
    sample = "~~~~\n~~~\n\n# Heading\n~~~~"
    doc = await vault.ingest(CURATED_ID, "Notes.md", f"{code}\n\n{sample}\n\nAfter")
    assert doc.unit_labels == ["Page 1", "Page 2", "Page 3"]
    assert (await vault.page(CURATED_ID, doc.id, 1)).page_text == code
    assert (await vault.page(CURATED_ID, doc.id, 2)).page_text == sample


@pytest.fixture(scope="module")
def lessons(tmp_path_factory):
    folder = tmp_path_factory.mktemp("lessons")
    generate(folder)
    return folder


@pytest.mark.parametrize("extension,unit", [("pdf", "Page"), ("docx", "Page"), ("pptx", "Slide")])
async def test_figures_belong_to_their_cited_unit_and_follow_exclusion(
    vault, lessons, extension, unit
):
    path = lessons / f"lesson.{extension}"
    doc = await vault.ingest(CURATED_ID, path.name, path.read_bytes())
    assert doc.unit_labels == [f"{unit} 1", f"{unit} 2"]
    assert doc.figure_count == 1
    assert doc.indexed_chunks == 2
    assert await vault.documents(CURATED_ID) == [doc]
    (tides,) = await vault.search(CURATED_ID, "tides")
    assert (tides.label, tides.page_text) == (f"{unit} 1", "Diagram of tides")
    (digest,) = tides.figure_hashes
    data_url = await vault.figure(CURATED_ID, doc.id, 1, digest)
    assert data_url.startswith("data:image/png;base64,")
    pixels = base64.b64decode(data_url.split(",")[1])
    assert digest == hashlib.sha256(pixels).hexdigest()
    if extension != "pdf":
        assert pixels == (lessons / "tides.png").read_bytes()
    with pytest.raises(LookupError):
        await vault.figure(CURATED_ID, doc.id, 2, digest)
    with pytest.raises(LookupError):
        await vault.figure(uuid4(), doc.id, 1, digest)
    await vault.revise(CURATED_ID, doc.id, None, None, [1])
    with pytest.raises(LookupError):
        await vault.figure(CURATED_ID, doc.id, 1, digest)
    assert await vault.search(CURATED_ID, "tides") == []
    (other,) = await vault.search(CURATED_ID, "Moon")
    assert (other.label, other.figure_hashes) == (f"{unit} 2", [])
    await vault.revise(CURATED_ID, doc.id, None, None, [])
    assert await vault.figure(CURATED_ID, doc.id, 1, digest) == data_url
    await vault.delete_document(CURATED_ID, doc.id)
    with pytest.raises(LookupError):
        await vault.figure(CURATED_ID, doc.id, 1, digest)


@pytest.mark.parametrize(
    "extension,labels,first",
    [
        ("xlsx", ["Sheet Coast", "Sheet Sea"], "Diagram of tides\t10"),
        ("epub", ["Chapter 1", "Chapter 2"], "Diagram of tides"),
    ],
)
async def test_ordered_sheets_and_spine_chapters_are_citable_units(
    vault, lessons, extension, labels, first
):
    path = lessons / f"lesson.{extension}"
    doc = await vault.ingest(CURATED_ID, path.name, path.read_bytes())
    assert doc.unit_labels == labels
    assert (await vault.page(CURATED_ID, doc.id, 1)).page_text == first
    (hit,) = await vault.search(CURATED_ID, "Moon")
    assert (hit.page, hit.label) == (2, labels[1])
    await vault.revise(CURATED_ID, doc.id, None, None, [2])
    assert await vault.search(CURATED_ID, "Moon") == []
    async with vault.engine.connect() as db:
        (active,) = await vault.readings(CURATED_ID, [doc.chapter], db)
        assert active[1].label == labels[0]


@pytest.mark.parametrize("name", ["lesson.mm", "lesson.opml", "lesson.xmind", "classic.xmind"])
async def test_map_nodes_preserve_preorder_topic_paths_and_exact_citations(vault, lessons, name):
    doc = await vault.ingest(CURATED_ID, name, (lessons / name).read_bytes())
    assert doc.unit_labels == ["Node 1", "Node 2", "Node 3", "Node 4"]
    assert doc.topics == ["Ocean", "Ocean / Tides", "Ocean / Tides / Moon", "Ocean / Waves"]
    (moon,) = await vault.search(CURATED_ID, "Moon")
    assert (moon.label, moon.page_text) == ("Node 3", "Ocean / Tides / Moon")
    await vault.revise(CURATED_ID, doc.id, None, None, [3])
    assert await vault.search(CURATED_ID, "Moon") == []
    with pytest.raises(LookupError):
        await vault.page(CURATED_ID, doc.id, 3)


async def test_standalone_scan_image_retains_pixels_until_confirmed_text_is_added(vault, lessons):
    pixels = (lessons / "tides.png").read_bytes()
    digest = hashlib.sha256(pixels).hexdigest()
    doc = await vault.ingest(CURATED_ID, "coast.png", pixels)
    assert doc.scan_pages == [1] and doc.indexed_chunks == 0
    assert doc.figure_hashes == [[digest]]
    assert await vault.search(CURATED_ID, "Moon") == []
    await vault.supplement(CURATED_ID, doc.id, 1, "Moon")
    (hit,) = await vault.search(CURATED_ID, "Moon")
    assert hit.figure_hashes == [digest]
    with pytest.raises(InvalidMaterial):
        await vault.ingest(CURATED_ID, "broken.png", b"broken")
    assert (await vault.documents(CURATED_ID))[0].indexed_chunks == 1


async def test_unreadable_map_structure_never_creates_partial_nodes(vault, tmp_path):
    path = tmp_path / "broken.xmind"
    with ZipFile(path, "w") as archive:
        bad = {"rootTopic": {"title": "Ocean", "children": {"attached": ""}}}
        archive.writestr("content.json", json.dumps([bad]))
    with pytest.raises(InvalidMaterial):
        await vault.ingest(CURATED_ID, path.name, path.read_bytes())
    for raw in (
        b'<invalid><node TEXT="Ocean"/></invalid>',
        b'<?xml version="1.0" encoding="no-such-format"?><map/>',
        b'<!DOCTYPE map [<!ENTITY missing "Ocean">]><map><node TEXT="&missing;"/></map>',
    ):
        with pytest.raises(InvalidMaterial):
            await vault.ingest(CURATED_ID, "map.mm", raw)
    assert await vault.documents(CURATED_ID) == []

async def test_textbook_outline_routes_queries_before_rendering_bounded_pages(vault):
    with pymupdf.open() as pdf:
        for n in range(30):
            pdf.new_page().insert_text((80, 80), f"Evidence {n + 1}")
        pdf.set_toc([[1, "Intro", 1], [1, "Phototropism", 17], [1, "Appendix", 22]])
        doc = await vault.ingest(CURATED_ID, "book.pdf", pdf.tobytes())
    await vault.revise(CURATED_ID, doc.id, None, None, [18])
    hits = await vault.search(CURATED_ID, "Phototropism", images=True)
    assert [hit.page for hit in hits] == [17, 19, 20, 21]
    assert hits[0].passage == "Evidence 17"
    assert sum(bool(hit.page_image) for hit in hits) == 2
    assert hits[0].page_image.startswith("data:image/png;base64,")
    assert not any(hit.page_image for hit in await vault.search(CURATED_ID, "Phototropism"))
    assert not await vault.search(CURATED_ID, "Phototropism", chapters=["other"])
    await vault.delete_document(CURATED_ID, doc.id)
    assert not await vault.search(CURATED_ID, "Phototropism")

async def test_retrieval_report_tracks_worker_scores_and_recovery(tmp_path, monkeypatch, database_url):
    import asyncio

    monkeypatch.setenv("VERAFOLIO_RERANK_MODEL", str(tmp_path))
    monkeypatch.setenv("PYTHONPATH", str(tmp_path))
    module = tmp_path / "sentence_transformers.py"
    module.write_text("""
from pathlib import Path
class CrossEncoder:
    def __init__(self, model, *, local_files_only):
        assert local_files_only
        if Path(model, "missing").exists():
            raise SystemExit(1)
    def predict(self, pairs):
        if Path(__file__).with_name("crash").exists():
            raise SystemExit(1)
        return [float("second" in passage) for _, passage in pairs]
""")
    app = create_app(database_url)
    async with app.router.lifespan_context(app):
        vault = app.state.vault
        doc = await vault.ingest(CURATED_ID, "reading", "Plants first\n\nPlants second")
        kwargs = dict(space_id=CURATED_ID, cases=[("Plants", "", {f"{doc.id}:2"})], k=1)
        report = await vault.retrieval_report(**kwargs)
        result = report["queries"][0]
        assert report["Recall@1"] == report["MRR"] == 1
        assert result["rerank"] == "cross_encoder"
        assert result["scores"] == [1, 0]
        (tmp_path / "crash").touch()
        failed = (await vault.retrieval_report(**kwargs))["queries"][0]
        assert failed["rerank"] == "unavailable"
        assert failed["scores"] == failed["original_scores"] == result["original_scores"]
        (tmp_path / "crash").unlink()
        vault.reranker.idle_seconds = 0.05
        assert (await vault.retrieval_report(**kwargs))["queries"][0] == result
        (tmp_path / "missing").touch()
        await asyncio.sleep(0.2)
        assert (await vault.retrieval_report(**kwargs))["queries"][0] == failed


async def test_query_rewrite_timeout_and_failure_preserve_original_query(vault):
    import asyncio

    doc = await vault.ingest(CURATED_ID, "plants", "Water lilies\n\nIt rains")
    cases = [("It", "lilies", {f"{doc.id}:1"})]
    report = await vault.retrieval_report(CURATED_ID, cases)
    assert report["queries"][0]["pages"] == [f"{doc.id}:1"]

    async def stalled(*args):
        await asyncio.sleep(10)

    async def failed(*args):
        raise ValueError

    for rewrite, status in [(stalled, "timeout"), (failed, "invalid")]:
        vault.query_rewrite = rewrite
        async with asyncio.timeout(1):
            result = (await vault.retrieval_report(CURATED_ID, cases))["queries"][0]
        assert result["rewrite"] == status
        assert result["pages"] == [f"{doc.id}:2"]
        assert "lilies" not in json.dumps(result)


async def test_retrieval_report_pairs_visible_pages_with_scores_even_when_no_terms_match(vault):
    text = "\n\n".join(f"Ocean passage {page}" for page in range(1, 9))
    doc = await vault.ingest(CURATED_ID, "Ocean", text)
    relevant = {f"{doc.id}:1"}
    report = await vault.retrieval_report(CURATED_ID, [("Ocean", "", relevant), ("?!", "", relevant)])
    ranked, empty = report["queries"]
    assert len(ranked["scores"]) == len(ranked["pages"]) == 5
    assert ranked["original_pages"] == ranked["pages"]
    assert ranked["original_scores"] == ranked["scores"]
    assert empty["rerank"] == "no_candidates"
    assert empty["pages"] == empty["scores"] == empty["original_pages"] == empty["original_scores"] == []
    assert "Ocean" not in json.dumps(report)
