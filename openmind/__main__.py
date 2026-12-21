import asyncio
import os

import uvicorn

from .main import create_app

app = create_app(os.environ["OPENMIND_DATABASE_URL"])
server = uvicorn.Server(uvicorn.Config(app, port=int(os.getenv("OPENMIND_API_PORT", "8000"))))
# On Windows, psycopg needs a selector loop instead of the default proactor.
asyncio.run(server.serve(), loop_factory=asyncio.SelectorEventLoop)
