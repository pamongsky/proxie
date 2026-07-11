import logging
import os
from dotenv import load_dotenv

load_dotenv()

ENVIRONMENT = os.getenv("ENVIRONMENT", "development")

log_level = logging.DEBUG if ENVIRONMENT == "development" else logging.INFO

logging.basicConfig(
    level=log_level,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)

# Suppress noisy third-party debug logs
for noisy in ("httpcore", "httpx", "hpack", "h2", "apscheduler.scheduler", "tzlocal"):
    logging.getLogger(noisy).setLevel(logging.WARNING)

logger = logging.getLogger("proxie")
