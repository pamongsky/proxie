"""
Downloads Router

Serve Electron installer for users to download.
"""

from fastapi import APIRouter
from fastapi.responses import Response, JSONResponse
import os
import zipfile
import shutil
from pathlib import Path

router = APIRouter(prefix="/downloads", tags=["downloads"])

# Path to Electron build
ELECTRON_FOLDER = Path(__file__).parent.parent.parent / "electron" / "dist" / "win-unpacked"
ELECTRON_EXE_PATH = ELECTRON_FOLDER / "Proxie Float.exe"
ELECTRON_ZIP_PATH = Path(__file__).parent.parent.parent / "electron" / "dist" / "Proxie-Float.zip"
ELECTRON_INSTALLER_PATH = Path(__file__).parent.parent.parent / "electron" / "dist" / "Proxie Float Setup 1.0.0.exe"


def create_electron_zip():
    """Create ZIP file from unpacked Electron build."""
    if not ELECTRON_FOLDER.exists():
        return False
    with zipfile.ZipFile(ELECTRON_ZIP_PATH, 'w', zipfile.ZIP_DEFLATED) as zipf:
        for root, dirs, files in os.walk(ELECTRON_FOLDER):
            for file in files:
                file_path = Path(root) / file
                arcname = file_path.relative_to(ELECTRON_FOLDER)
                zipf.write(file_path, arcname)
    return True


@router.get("/electron")
async def download_electron():
    """Download Proxie Float installer — reads entire file into memory first to avoid file lock issues."""
    if ELECTRON_INSTALLER_PATH.exists():
        # Read entire file into memory so backend releases the file handle immediately
        with open(ELECTRON_INSTALLER_PATH, "rb") as f:
            data = f.read()
        return Response(
            content=data,
            media_type="application/octet-stream",
            headers={
                "Content-Disposition": "attachment; filename=Proxie-Float-Setup.exe",
                "Content-Length": str(len(data)),
            }
        )

    if not ELECTRON_FOLDER.exists():
        return JSONResponse(
            status_code=404,
            content={"error": "Electron app not built yet", "message": "Run 'npm run build:installer' in electron folder"}
        )

    # Fallback: ZIP
    if not ELECTRON_ZIP_PATH.exists() or ELECTRON_EXE_PATH.stat().st_mtime > ELECTRON_ZIP_PATH.stat().st_mtime:
        if not create_electron_zip():
            return JSONResponse(status_code=500, content={"error": "Failed to create ZIP file"})

    with open(ELECTRON_ZIP_PATH, "rb") as f:
        data = f.read()
    return Response(
        content=data,
        media_type="application/zip",
        headers={
            "Content-Disposition": "attachment; filename=Proxie-Float.zip",
            "Content-Length": str(len(data)),
        }
    )


@router.get("/electron/info")
async def electron_info():
    if ELECTRON_INSTALLER_PATH.exists():
        size_mb = round(ELECTRON_INSTALLER_PATH.stat().st_size / (1024 * 1024), 2)
        return {
            "available": True,
            "version": "1.0.0",
            "size_mb": size_mb,
            "download_url": "/downloads/electron",
            "filename": "Proxie-Float-Setup.exe",
            "type": "installer",
            "description": "Windows installer — double click, next-next-finish, auto shortcut di Desktop & Start Menu"
        }
    
    if not ELECTRON_FOLDER.exists():
        return {"available": False, "message": "Electron app not built"}
    
    total_size = sum(f.stat().st_size for f in ELECTRON_FOLDER.rglob('*') if f.is_file())
    return {
        "available": True,
        "version": "1.0.0",
        "size_mb": round(total_size / (1024 * 1024), 2),
        "download_url": "/downloads/electron",
        "filename": "Proxie-Float.zip",
        "type": "zip",
        "description": "ZIP — extract dulu baru jalankan Proxie Float.exe"
    }
