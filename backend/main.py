from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

load_dotenv()

from app.core.config import settings
from app.routers import auth, rfq
from app.services.gemini import init_gemini

init_gemini()

app = FastAPI(
    title="ManufactureAI API",
    description="智慧製造 AI 平台後端 API",
    version="0.2.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(rfq.router)

@app.get("/", tags=["Health"])
async def root():
    return {"message": "ManufactureAI API is running", "version": "0.2.0", "status": "ok"}

@app.get("/health", tags=["Health"])
async def health_check():
    return {
        "status": "healthy",
        "app": settings.APP_NAME,
        "env": settings.APP_ENV,
        "supabase": "connected" if settings.SUPABASE_URL else "not configured",
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host=settings.HOST, port=settings.PORT, reload=True)
