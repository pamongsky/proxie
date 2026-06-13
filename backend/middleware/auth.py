import os
from fastapi import Request, HTTPException
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from dotenv import load_dotenv

load_dotenv()

AUTH_TOKEN = os.getenv("AUTH_TOKEN", "")


class AuthMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        # Skip auth untuk OPTIONS (CORS preflight) dan health check
        if request.method == "OPTIONS" or request.url.path == "/health":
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
            return JSONResponse(status_code=401, content={"detail": "Unauthorized"})

        token = auth_header.replace("Bearer ", "")
        if token != AUTH_TOKEN:
            return JSONResponse(status_code=401, content={"detail": "Unauthorized"})

        return await call_next(request)
