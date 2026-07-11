import os
from typing import List
import voyageai
from dotenv import load_dotenv
from utils.logger import logger

load_dotenv()

VOYAGE_API_KEY = os.getenv("VOYAGE_API_KEY")
EMBEDDING_MODEL = "voyage-4-lite"
EMBEDDING_DIMENSIONS = 1024

_client = None


def get_voyage_client() -> voyageai.Client:
    global _client
    if _client is None:
        _client = voyageai.Client(api_key=VOYAGE_API_KEY)
    return _client


async def generate_embedding(text: str) -> List[float]:
    try:
        client = get_voyage_client()
        result = client.embed([text], model=EMBEDDING_MODEL)
        return result.embeddings[0]
    except Exception as e:
        logger.error(f"Failed to generate embedding: {e}")
        return [0.0] * EMBEDDING_DIMENSIONS
