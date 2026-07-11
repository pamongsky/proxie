import os
import redis as redis_client
from dotenv import load_dotenv
from utils.logger import logger

load_dotenv()

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379")

_redis = None
_using_fallback = False


def get_redis():
    global _redis, _using_fallback
    if _redis is None:
        try:
            client = redis_client.from_url(REDIS_URL, decode_responses=True, socket_connect_timeout=3, protocol=2)
            client.ping()
            _redis = client
            _using_fallback = False
            logger.info("Redis connected successfully")
        except Exception as e:
            logger.warning(f"Redis unavailable ({e}) — using in-memory fallback. Call data will not persist across restarts.")
            _redis = InMemoryFallback()
            _using_fallback = True
    return _redis


def is_using_fallback() -> bool:
    return _using_fallback


def reset_redis():
    """Force reconnect — dipanggil jika koneksi Redis perlu di-reset."""
    global _redis
    _redis = None


class InMemoryFallback:
    """Fallback jika Redis tidak available — data tidak persist antar restart server."""

    def __init__(self):
        self._store: dict = {}

    def get(self, key):
        return self._store.get(key)

    def set(self, key, value, ex=None):
        self._store[key] = value

    def setex(self, key, time, value):
        self._store[key] = value

    def delete(self, *keys):
        for key in keys:
            self._store.pop(key, None)

    def exists(self, key):
        return key in self._store

    def rpush(self, key, *values):
        if key not in self._store:
            self._store[key] = []
        self._store[key].extend(values)

    def lrange(self, key, start, end):
        data = self._store.get(key, [])
        if end == -1:
            return data[start:]
        return data[start:end + 1]

    def ping(self):
        return True
