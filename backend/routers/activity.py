"""
Activity Events Router

WebSocket endpoint untuk menerima activity events dari:
- Electron Float app (system-wide activity detection)
- Browser extensions
- Native apps

Events di-broadcast ke semua connected clients.
"""

from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Query
from typing import Dict, Set
import json
from utils.logger import logger
from datetime import datetime


router = APIRouter(prefix="/activity", tags=["activity"])


# Store active WebSocket connections
# Key: session_id, Value: Set of WebSocket connections
connections: Dict[str, Set[WebSocket]] = {}


@router.websocket("/ws/{session_id}")
async def activity_websocket(
    websocket: WebSocket,
    session_id: str,
    client_type: str = Query("web", description="web, electron, or mobile"),
):
    """
    WebSocket endpoint for activity events.
    
    Clients can:
    - Send activity events (type: activity_detected, activity_idle)
    - Receive activity events from other clients
    
    Use case:
    - Electron Float app sends system-wide activity → All clients receive → Pause auto-type
    - Web client sends browser activity → Electron receives → Update UI
    """
    
    await websocket.accept()
    
    # Add to connections pool
    if session_id not in connections:
        connections[session_id] = set()
    connections[session_id].add(websocket)
    
    logger.info(f"[Activity WS] Client connected: session={session_id}, type={client_type}, total={len(connections[session_id])}")
    
    # Send welcome message
    await websocket.send_json({
        "type": "connected",
        "session_id": session_id,
        "client_type": client_type,
        "timestamp": datetime.now().isoformat(),
    })
    
    try:
        while True:
            # Receive message from client
            data = await websocket.receive_text()
            
            try:
                message = json.loads(data)
                event_type = message.get("type")
                
                logger.debug(f"[Activity WS] Received: session={session_id}, type={event_type}, from={client_type}")
                
                # Broadcast to all other clients in this session
                for conn in connections[session_id]:
                    if conn != websocket:  # Don't echo back to sender
                        try:
                            await conn.send_json({
                                **message,
                                "from_client_type": client_type,
                                "timestamp": datetime.now().isoformat(),
                            })
                        except Exception as e:
                            logger.error(f"[Activity WS] Failed to broadcast: {e}")
                            # Remove dead connection
                            connections[session_id].discard(conn)
                
            except json.JSONDecodeError:
                logger.warning(f"[Activity WS] Invalid JSON received: {data[:100]}")
                await websocket.send_json({
                    "type": "error",
                    "message": "Invalid JSON format",
                })
            
    except WebSocketDisconnect:
        logger.info(f"[Activity WS] Client disconnected: session={session_id}, type={client_type}")
    except Exception as e:
        logger.error(f"[Activity WS] Error: {e}")
    finally:
        # Cleanup
        if session_id in connections:
            connections[session_id].discard(websocket)
            if not connections[session_id]:
                del connections[session_id]
        
        logger.info(f"[Activity WS] Cleanup done: session={session_id}, remaining={len(connections.get(session_id, []))}")


@router.get("/status")
async def get_activity_status():
    """
    Get current activity detection status.
    Returns number of active sessions and connections.
    """
    return {
        "active_sessions": len(connections),
        "total_connections": sum(len(conns) for conns in connections.values()),
        "sessions": {
            session_id: len(conns)
            for session_id, conns in connections.items()
        },
    }
