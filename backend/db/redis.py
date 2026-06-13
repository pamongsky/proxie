import os
import redis as redis_client
from dotenv import load_dotenv

load_dotenv()

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379")

_redis = None


def get_redis():
    global _redis
    if _redis is None:
        try:
            _redis = redis_client.from_url(REDIS_URL, decode_responses=True)
            _redis.ping()
        except Exception:
            # Degraded mode — Redis tidak available, pakai in-memory fallback
            _redis = InMemoryFallback()
    return _redis


class InMemoryFallback:
    """Fallback jika Redis tidak available — data tidak persist antar request"""

    def __init__(self):
        self._store = {}

    def get(self, key):
        return self._store.get(key)

    def set(self, key, value, ex=None):
        self._store[key] = value

    def setex(self, key, time, value):
        self._store[key] = value

    def delete(self, key):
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
