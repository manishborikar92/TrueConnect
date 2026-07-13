import os
import hashlib
import random
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

app = FastAPI(title="TrueConnect Embedding Service")

# Attempt to load sentence-transformers model. If it fails, fall back to deterministic mock.
MODEL_NAME = "all-MiniLM-L6-v2"
model = None
using_mock = False

try:
    from sentence_transformers import SentenceTransformer
    print(f"Loading SentenceTransformer model '{MODEL_NAME}'...")
    model = SentenceTransformer(MODEL_NAME)
    print("Model loaded successfully.")
except Exception as e:
    print(f"Warning: Could not load sentence-transformers model due to: {e}")
    print("Falling back to deterministic mock embedding generator.")
    using_mock = True

class EmbeddingRequest(BaseModel):
    text: str

class EmbeddingResponse(BaseModel):
    embedding: list[float]
    using_mock: bool

def generate_mock_embedding(text: str) -> list[float]:
    # Deterministic generation based on SHA-256 hash of the text
    h = hashlib.sha256(text.encode("utf-8")).hexdigest()
    seed = int(h, 16) % (2**32)
    random.seed(seed)
    
    # Generate 384 floats (same dimension as all-MiniLM-L6-v2)
    vector = [random.uniform(-1.0, 1.0) for _ in range(384)]
    
    # Normalize to unit length
    magnitude = sum(x**2 for x in vector)**0.5
    if magnitude > 0:
        vector = [x / magnitude for x in vector]
    return vector

@app.post("/embed", response_model=EmbeddingResponse)
def get_embedding(req: EmbeddingRequest):
    if not req.text.strip():
        raise HTTPException(status_code=400, detail="Text content cannot be empty.")
    
    try:
        if model is not None and not using_mock:
            # Use sentence transformers model
            vector = model.encode(req.text).tolist()
            return EmbeddingResponse(embedding=vector, using_mock=False)
        else:
            # Fallback mock
            vector = generate_mock_embedding(req.text)
            return EmbeddingResponse(embedding=vector, using_mock=True)
    except Exception as e:
        print(f"Error during embedding generation: {e}")
        # Fallback to mock embedding on any runtime failure
        vector = generate_mock_embedding(req.text)
        return EmbeddingResponse(embedding=vector, using_mock=True)

@app.get("/health")
def health():
    return {"status": "ok", "using_mock": using_mock or model is None}

if __name__ == "__main__":
    import uvicorn
    # Allow port to be configurable via env var
    port = int(os.getenv("PORT", 8001))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)
