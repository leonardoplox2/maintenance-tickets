from fastapi import APIRouter

from app.routers.dependencies import TicketServiceDep
from app.schemas.tickets import Operator

router = APIRouter(prefix="/api/v1/operators", tags=["operators"])


@router.get("")
def list_operators(service: TicketServiceDep) -> list[Operator]:
    return service.operators()
