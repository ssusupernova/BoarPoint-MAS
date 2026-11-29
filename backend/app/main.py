
from fastapi import FastAPI, Depends, HTTPException
from sqlalchemy import text

from app.database import engine

from sqlalchemy.orm import Session

from app.database import get_db
from app.agents.renter_agent import RenterAgent
from app.agents.provider_agent import ProviderAgent
from app.agents.matchmaking_agent import MatchmakingAgent

app = FastAPI(
    title="BoardPoint MAS API",
    description=(
        "Multi-Agent System for Autonomous Matchmaking "
        "and Contract Negotiation in Accommodation Booking."
    ),
    version="1.0.0"
)


@app.get("/")
def root():
    return {
        "message": "BoardPoint MAS API is running!",
        "status": "online"
    }


@app.get("/health")
def health_check():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))

        return {
            "status": "healthy",
            "database": "connected"
        }

    except Exception:
        return {
            "status": "unhealthy",
            "database": "disconnected"
        }

@app.get("/api/agents/renter/{renter_id}/preferences")
def get_renter_preferences(
    renter_id: str,
    db: Session = Depends(get_db)
):
    agent = RenterAgent(db)

    result = agent.get_renter_preferences(renter_id)

    if not result["success"]:
        raise HTTPException(
            status_code=404,
            detail=result["message"]
        )

    return result

@app.get("/api/agents/provider/{provider_id}/information")
def get_provider_information(
    provider_id: str,
    db: Session = Depends(get_db)
):
    agent = ProviderAgent(db)

    result = agent.get_provider_information(provider_id)

    if not result["success"]:
        raise HTTPException(
            status_code=404,
            detail=result["message"]
        )

    return result

@app.get("/api/agents/matchmaking/{renter_id}")
def find_matching_rooms(
    renter_id: str,
    db: Session = Depends(get_db)
):
    agent = MatchmakingAgent(db)

    result = agent.find_matching_rooms(renter_id)

    if not result["success"]:
        raise HTTPException(
            status_code=404,
            detail=result["message"]
        )

    return result


