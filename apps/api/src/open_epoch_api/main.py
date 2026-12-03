"""FastAPI application: health, CORS, and Strawberry GraphQL."""

from __future__ import annotations

from contextlib import AsyncExitStack, asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from strawberry.fastapi import GraphQLRouter

from open_epoch_api.config import Settings
from open_epoch_api.graphql_schema import schema

# A refused connection, a timeout, and a driver error are the same outcome
# for a caller: the database is not available. The response stays generic
# so a failure cannot echo a connection string.
_DB_UNAVAILABLE = (SQLAlchemyError, OSError, TimeoutError)


def create_app(settings: Settings | None = None) -> FastAPI:
    resolved = settings or Settings.from_env()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        engine = create_async_engine(
            resolved.database_url,
            pool_pre_ping=True,
            connect_args={"timeout": 3},
        )
        app.state.engine = engine
        app.state.sessionmaker = async_sessionmaker(engine, expire_on_commit=False)
        yield
        await engine.dispose()

    app = FastAPI(title="Open Epoch API", version="0.1.0", lifespan=lifespan)
    app.state.settings = resolved

    @app.middleware("http")
    async def db_session(request: Request, call_next):
        if request.url.path == "/health":
            return await call_next(request)
        stack = AsyncExitStack()
        try:
            session = await stack.enter_async_context(request.app.state.sessionmaker())
        except _DB_UNAVAILABLE:
            return JSONResponse({"detail": "database unavailable"}, status_code=503)
        request.state.session = session
        try:
            return await call_next(request)
        finally:
            await stack.aclose()

    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(resolved.cors_origins),
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["*"],
    )

    @app.get("/health")
    async def health(request: Request) -> JSONResponse:
        try:
            async with request.app.state.sessionmaker() as session:
                await session.execute(text("SELECT 1"))
        except _DB_UNAVAILABLE:
            return JSONResponse(
                {"status": "degraded", "database": "unavailable"},
                status_code=503,
            )
        return JSONResponse({"status": "ok", "database": "connected"})

    async def context_getter(request: Request) -> dict:
        return {"session": request.state.session}

    app.include_router(
        GraphQLRouter(schema, context_getter=context_getter, allow_queries_via_get=True),
        prefix="/graphql",
    )
    return app


app = create_app()
