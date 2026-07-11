import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from dotenv import load_dotenv

load_dotenv()

from middleware.auth import AuthMiddleware
from routers import brain, projects, milestones, call, assistant, warnings, proposals, phrases, import_conversation, debrief, knowledge, demo, templates, files, codebase, interview, monitoring, detection, typing, activity, downloads
from scheduler.jobs import setup_scheduler, shutdown_scheduler
from utils.logger import logger


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Proxie backend starting...")
    setup_scheduler()
    yield
    logger.info("Proxie backend shutting down...")
    shutdown_scheduler()


app = FastAPI(
    title="Proxie API",
    description="AI-powered freelance client call assistant",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS
_raw_origins = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,https://proxie.vercel.app")
_allowed_origins = [o.strip() for o in _raw_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    # Regex biar HP di LAN (192.168.x.x, 10.x.x.x) juga bisa akses backend
    allow_origin_regex=r"^http://(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)[\d.]+(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Auth
app.add_middleware(AuthMiddleware)

# Routers
app.include_router(brain.router)
app.include_router(projects.router)
app.include_router(milestones.router)
app.include_router(call.router)
app.include_router(assistant.router)
app.include_router(warnings.router)
app.include_router(proposals.router)
app.include_router(phrases.router)
app.include_router(import_conversation.router)
app.include_router(debrief.router)
app.include_router(knowledge.router)
app.include_router(demo.router)
app.include_router(templates.router)
app.include_router(files.router)
app.include_router(codebase.router)
app.include_router(interview.router)
app.include_router(monitoring.router)
app.include_router(detection.router)
app.include_router(typing.router)
app.include_router(activity.router)
app.include_router(downloads.router)


@app.get("/health")
async def health_check():
    return {"status": "ok", "service": "proxie-api"}
