from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
load_dotenv()  # 本地開發讀 .env；Railway 直接用環境變數，load_dotenv 無副作用
from app.core.config import settings
from app.routers import auth, rfq, options, quote, customers, factories, products, orders, purchases, quote_pdf, finance, email as email_router, stripe as stripe_router, newebpay as newebpay_router, inquiry as inquiry_router
from app.services.gemini import init_gemini
init_gemini()

app = FastAPI(title="ManufactureAI API", version="1.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(rfq.router)
app.include_router(options.router)
app.include_router(quote.router)
app.include_router(customers.router)
app.include_router(factories.router)
app.include_router(products.router)
app.include_router(orders.router)
app.include_router(purchases.router)
app.include_router(quote_pdf.router)
app.include_router(finance.router)
app.include_router(email_router.router)
app.include_router(stripe_router.router)
app.include_router(newebpay_router.router)
app.include_router(inquiry_router.router)


@app.get("/", tags=["Health"])
async def root():
    return {"message": "ManufactureAI API is running", "version": "1.1.0", "status": "ok"}


@app.get("/health", tags=["Health"])
async def health_check():
    return {"status": "healthy", "app": settings.APP_NAME, "env": settings.APP_ENV, "version": "1.1.0"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host=settings.HOST, port=settings.PORT, reload=True)
