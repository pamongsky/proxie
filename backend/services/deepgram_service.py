import os
import json
from typing import Callable, Awaitable
from deepgram import DeepgramClient, LiveTranscriptionEvents, LiveOptions
from dotenv import load_dotenv
from utils.logger import logger

load_dotenv()

DEEPGRAM_API_KEY = os.getenv("DEEPGRAM_API_KEY")

DEEPGRAM_OPTIONS = LiveOptions(
    model="nova-2",
    language="en-US",
    smart_format=True,
    interim_results=True,
    utterance_end_ms="1000",
    vad_events=True,
    encoding="opus",
    sample_rate=48000,
)


def create_deepgram_client() -> DeepgramClient:
    return DeepgramClient(api_key=DEEPGRAM_API_KEY)


async def start_deepgram_connection(
    on_transcript: Callable[[str, bool], Awaitable[None]],
    on_error: Callable[[str], Awaitable[None]],
):
    try:
        client = create_deepgram_client()
        connection = client.listen.asyncwebsocket.v("1")

        async def on_message(self, result, **kwargs):
            try:
                transcript = result.channel.alternatives[0].transcript
                is_final = result.is_final
                if transcript:
                    await on_transcript(transcript, is_final)
            except Exception as e:
                logger.error(f"Deepgram message processing error: {e}")

        async def on_error_handler(self, error, **kwargs):
            logger.error(f"Deepgram error: {error}")
            await on_error(str(error))

        connection.on(LiveTranscriptionEvents.Transcript, on_message)
        connection.on(LiveTranscriptionEvents.Error, on_error_handler)

        await connection.start(DEEPGRAM_OPTIONS)
        return connection
    except Exception as e:
        logger.error(f"Failed to start Deepgram connection: {e}")
        raise


async def send_audio_to_deepgram(connection, audio_data: bytes):
    try:
        await connection.send(audio_data)
    except Exception as e:
        logger.error(f"Failed to send audio to Deepgram: {e}")


async def close_deepgram_connection(connection):
    try:
        await connection.finish()
        logger.info("Deepgram connection closed")
    except Exception as e:
        logger.error(f"Failed to close Deepgram connection: {e}")
