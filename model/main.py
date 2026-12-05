
from fastapi import FastAPI

app = FastAPI(
    title="TraceX AI Model Service",
    description="Independent AI inference service",
    version="1.0.0"
)

@app.get("/")
def home():
    return {
        "service": "TraceX AI Model",
        "status": "online"
    }

@app.get("/health")
def health():
    return {
        "status": "healthy",
        "service": "model"
    }
