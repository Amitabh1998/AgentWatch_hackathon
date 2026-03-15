from fastapi import FastAPI
from engine.config import WORKER_ID

app = FastAPI()


@app.get("/engine/health")
def health():
    return {"status": "ok", "worker_id": WORKER_ID}
