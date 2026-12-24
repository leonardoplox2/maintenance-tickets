from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.errors import register_error_handlers
from app.routers import health, operators, tickets

app = FastAPI(title="Maintenance Tickets API", version="1.0.0")

register_error_handlers(app)
# Added last so it wraps everything else, including error responses.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin],
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["Content-Type"],
)

app.include_router(tickets.router)
app.include_router(operators.router)
app.include_router(health.router)
