from typing import Protocol
from uuid import UUID

from httpx import HTTPError
from pydantic import BaseModel, FiniteFloat, TypeAdapter
from sqlalchemy import text


class InvalidMaterial(ValueError):
    pass


class VectorStorePort(Protocol):
    async def publish(self, space: UUID, version: UUID, points: dict[UUID, list[float]]): ...

    async def search(
        self, space: UUID, version: UUID, eligible: list[UUID], vector: list[float]
    ): ...

    async def purge(self, space: UUID, version: UUID): ...


class PgVectorAdapter:
    def __init__(self, db):
        self.db = db

    async def publish(self, space, version, points):
        await self.db.execute(
            text("""
                INSERT INTO chunk_vectors (space_id, version, point_id, embedding)
                VALUES (:space, :version, :id, CAST(:vector AS vector))
            """),
            [
                {"space": space, "version": version, "id": key, "vector": str(vector)}
                for key, vector in points.items()
            ],
        )

    async def search(self, space, version, eligible, vector):
        rows = await self.db.execute(
            text("""
                WITH candidates AS MATERIALIZED (
                    SELECT point_id, embedding FROM chunk_vectors
                    WHERE space_id = :space AND version = :version AND point_id = ANY(:eligible)
                )
                SELECT point_id, 1 - (embedding <=> CAST(:vector AS vector)) AS score
                FROM candidates WHERE embedding <=> CAST(:vector AS vector) < 0.65
                ORDER BY score DESC, point_id LIMIT 50
            """),
            {"space": space, "version": version, "eligible": eligible, "vector": str(vector)},
        )
        return {row.point_id: row.score for row in rows}

    async def purge(self, space, version):
        await self.db.execute(
            text("DELETE FROM chunk_vectors WHERE space_id = :space AND version = :version"),
            {"space": space, "version": version},
        )


class _Hit(BaseModel):
    id: UUID
    score: FiniteFloat


class QdrantHttpAdapter:
    def __init__(self, client):
        self.client = client

    async def _request(self, method, path, body=None):
        try:
            response = await self.client.request(method, path, json=body, follow_redirects=False)
            if method == "DELETE" and response.status_code == 404:
                return True
            response.raise_for_status()
            return response.json()["result"]
        except (HTTPError, ValueError, TypeError, KeyError):
            raise InvalidMaterial("Qdrant 服务不可用或返回数据无效") from None

    async def collections(self):
        result = await self._request("GET", "collections")
        try:
            return {item["name"] for item in result["collections"]}
        except (TypeError, KeyError):
            raise InvalidMaterial("Qdrant 服务返回数据无效") from None

    async def _collection(self, space, version, dimension=None):
        current = f"verafolio_{space}_{version}"
        previous = f"openmind_{space}_{version}"
        names = await self.collections()
        if previous in names:
            if current in names:
                raise InvalidMaterial("同一索引存在两个 Qdrant 集合，请先分别备份。")
            return previous
        if current not in names and dimension is not None:
            vectors = {"size": dimension, "distance": "Cosine"}
            if await self._request("PUT", f"collections/{current}", {"vectors": vectors}) is not True:
                raise InvalidMaterial("无法创建 Qdrant 集合")
        return current

    async def publish(self, space, version, points):
        name = await self._collection(space, version, len(next(iter(points.values()))))
        batch = [
            {"id": str(key), "vector": vector, "payload": {"space_id": str(space)}}
            for key, vector in points.items()
        ]
        await self._write(name, "PUT", "points", {"points": batch})

    async def _write(self, name, method, action, body):
        result = await self._request(method, f"collections/{name}/{action}?wait=true", body)
        if not isinstance(result, dict) or result.get("status") != "completed":
            raise InvalidMaterial("Qdrant 未完成写入")

    async def search(self, space, version, eligible, vector):
        result = await self._request(
            "POST",
            f"collections/{await self._collection(space, version)}/points/search",
            {
                "vector": vector,
                "limit": 50,
                "score_threshold": 0.35,
                "filter": {
                    "must": [
                        {"key": "space_id", "match": {"value": str(space)}},
                        {"has_id": list(map(str, eligible))},
                    ]
                },
            },
        )
        allowed = set(eligible)
        try:
            hits = TypeAdapter(list[_Hit]).validate_python(result)
        except ValueError:
            raise InvalidMaterial("Qdrant 检索结果无效") from None
        return {hit.id: hit.score for hit in hits if hit.id in allowed}

    async def remove(self, space, version, points):
        await self._write(
            await self._collection(space, version),
            "POST",
            "points/delete",
            {"points": list(map(str, points))},
        )

    async def purge(self, space, version):
        name = await self._collection(space, version)
        if await self._request("DELETE", f"collections/{name}") is not True:
            raise InvalidMaterial("无法删除 Qdrant 集合")
