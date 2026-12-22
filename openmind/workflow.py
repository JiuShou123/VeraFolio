from typing import TypedDict

from fastapi import HTTPException
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from langgraph.checkpoint.serde.jsonplus import JsonPlusSerializer
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt
from langsmith import tracing_context


class TutorState(TypedDict):
    batch_token: str
    submitted: bool


async def await_submission(state: TutorState):
    confirmed = interrupt({"batch_token": state["batch_token"]})
    if confirmed != state["batch_token"]:
        raise HTTPException(409, "测验已切换，请刷新")
    return {"submitted": True}


workflow = StateGraph(TutorState)
workflow.add_node(await_submission)
workflow.add_edge(START, "await_submission")
workflow.add_edge("await_submission", END)


async def checkpointer(db):
    # Use the same transaction for the interrupt and its draft or submission.
    connection = (await db.get_raw_connection()).driver_connection
    return AsyncPostgresSaver(connection, serde=JsonPlusSerializer(allowed_msgpack_modules=None))


async def checkpoint_quiz(db, space_id, batch_token, *, confirm=False):
    config = {"configurable": {"thread_id": str(space_id)}}
    token = str(batch_token)
    with tracing_context(enabled=False):
        graph = workflow.compile(checkpointer=await checkpointer(db))
        saved = await graph.aget_state(config)
        if saved.values.get("batch_token") != token:
            if saved.interrupts:
                raise HTTPException(409, "测验已切换，请刷新")
            await graph.ainvoke({"batch_token": token, "submitted": False}, config)
        elif not saved.interrupts:
            raise HTTPException(409, "本轮已交卷，请刷新")
        if confirm:
            result = await graph.ainvoke(Command(resume=token), config)
            if not result.get("submitted"):
                raise HTTPException(409, "交卷未完成，请重试")
