import json
from uuid import UUID, uuid4

import pymupdf
import pytest
from httpx import ASGITransport, AsyncClient, MockTransport, Response

from openmind.main import CURATED_ID, create_app
from openmind.vault import (
    ConsentRequired,
    InvalidMaterial,
    OpenAICompatibleEmbedder,
    OutboundConsent,
)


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
