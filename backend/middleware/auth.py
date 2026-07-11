import os
from fastapi import Request, HTTPException
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from dotenv import load_dotenv

load_dotenv()

AUTH_TOKEN = os.getenv("AUTH_TOKEN", "")


class AuthMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        # Skip auth untuk OPTIONS (CORS preflight), health check, dan API docs
        skip_auth_paths = ["/health", "/docs", "/openapi.json", "/redoc"]
        
        # Skip auth untuk downloads (public files)
        if request.url.path.startswith("/downloads/"):
            return await call_next(request)
        
        if request.method == "OPTIONS" or request.url.path in skip_auth_paths:
            return await call_next(request)

        # Skip auth untuk WebSocket upgrade — WebSocket kirim token via query param
        if request.headers.get("upgrade", "").lower() == "websocket":
            token = request.query_params.get("token", "")
            if token != AUTH_TOKEN:
                return JSONResponse(status_code=401, content={"detail": "Unauthorized"})
            return await call_next(request)

        # Check Authorization header untuk REST requests
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            print(f"[AUTH] Missing Bearer prefix. Header: {auth_header[:50]}")
            return JSONResponse(status_code=401, content={"detail": "Unauthorized"})

        token = auth_header.replace("Bearer ", "")
        if token != AUTH_TOKEN:
            print(f"[AUTH] Token mismatch! Received: {token[:20]}... Expected: {AUTH_TOKEN[:20]}...")
            return JSONResponse(status_code=401, content={"detail": "Unauthorized"})

        return await call_next(request)
