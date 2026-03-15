import os


DATABASE_URL = os.environ.get(
    "DATABASE_URL", "postgresql://agentwatch:agentwatch@localhost:5432/agentwatch"
)
REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6379")
WORKER_ID = os.environ.get("WORKER_ID", "worker-1")
LOG_LEVEL = os.environ.get("LOG_LEVEL", "info")
