from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
import os

load_dotenv()

app = FastAPI(
    title="ManufactureAI API",
    description="智慧製造 AI 平台後端 API",
    version="0.1.0",
)

origins = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/", tags=["Health"])
async def root():
    return {"message": "ManufactureAI API is running", "status": "ok"}

@app.get("/health", tags=["Health"])
async def health_check():
    return {
        "status": "healthy",
        "app": os.getenv("APP_NAME", "ManufactureAI"),
        "env": os.getenv("APP_ENV", "development"),
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host=os.getenv("HOST", "0.0.0.0"), port=int(os.getenv("PORT", 8000)), reload=True)
