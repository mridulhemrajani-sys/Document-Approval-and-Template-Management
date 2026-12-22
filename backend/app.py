from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

app = FastAPI()

origins = [
    "http://localhost:3000",      # React dev server
    "http://localhost:5173",      # Vite dev server
    "https://document-approval-and-template-mana-five.vercel.app",   # Production frontend
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_origin_regex=r"https://document-approval-and-template-management-.*\.vercel\.app",
    allow_credentials=True,          # Allows cookies/authentication headers
    allow_methods=["*"],             # Allows all HTTP methods (GET, POST, etc.)
    allow_headers=["*"],             # Allows all headers
)

from services.storage_service import StorageUnavailable


@app.exception_handler(StorageUnavailable)
async def storage_unavailable_handler(request: Request, exc: StorageUnavailable):
    # RustFS is down or misconfigured: say so instead of a bare 500.
    # The details are in the server log.
    return JSONResponse(
        status_code=503,
        content={"detail": "File storage is unavailable. Please try again shortly."},
    )


from routes.auth import auth_router
from routes.templates import templates_router
from routes.users import user_router
from routes.documents import document_routers
from routes.admin import admin_router
from routes.review import review_routers
from routes.bulk import bulk_router

app.include_router(auth_router)
app.include_router(templates_router)
app.include_router(user_router)
app.include_router(document_routers)
app.include_router(admin_router)
app.include_router(review_routers)
app.include_router(bulk_router)
