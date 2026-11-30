
from fastapi import FastAPI, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import engine, get_db

from app.agents.renter_agent import RenterAgent
from app.agents.provider_agent import ProviderAgent
from app.agents.matchmaking_agent import MatchmakingAgent
from app.agents.negotiation_agent import NegotiationAgent
from app.agents.booking_agent import BookingAgent


# =========================================================
# FASTAPI APPLICATION
# =========================================================

app = FastAPI(
    title="BoardPoint MAS API",
    description=(
        "Multi-Agent System for Autonomous Matchmaking "
        "and Contract Negotiation in Accommodation Booking."
    ),
    version="1.0.0"
)


# =========================================================
# ROOT ENDPOINT
# =========================================================

@app.get("/")
def root():
    return {
        "message": "BoardPoint MAS API is running!",
        "status": "online"
    }


# =========================================================
# HEALTH CHECK ENDPOINT
# =========================================================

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


# =========================================================
# RENTER AGENT
# =========================================================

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


# =========================================================
# PROVIDER AGENT
# =========================================================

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


# =========================================================
# MATCHMAKING AGENT
# =========================================================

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


# =========================================================
# NEGOTIATION AGENT - START NEGOTIATION
# =========================================================

@app.post("/api/agents/negotiation/start")
def start_negotiation(
    room_id: str,
    renter_id: str,
    proposed_rent: float,
    proposed_deposit: float,
    proposed_lease_months: int,
    db: Session = Depends(get_db)
):
    agent = NegotiationAgent(db)

    result = agent.start_negotiation(
        room_id=room_id,
        renter_id=renter_id,
        proposed_rent=proposed_rent,
        proposed_deposit=proposed_deposit,
        proposed_lease_months=proposed_lease_months
    )

    return {
        "success": True,
        **result
    }


# =========================================================
# NEGOTIATION AGENT - RESPOND TO COUNTEROFFER
# =========================================================

@app.post("/api/agents/negotiation/{negotiation_id}/respond")
def respond_to_counteroffer(
    negotiation_id: str,
    proposed_rent: float,
    proposed_deposit: float,
    proposed_lease_months: int,
    db: Session = Depends(get_db)
):
    agent = NegotiationAgent(db)

    result = agent.respond_to_counteroffer(
        negotiation_id=negotiation_id,
        proposed_rent=proposed_rent,
        proposed_deposit=proposed_deposit,
        proposed_lease_months=proposed_lease_months
    )

    return {
        "success": True,
        **result
    }

# =========================================================
# BOOKING AGENT - CONFIRM BOOKING
# =========================================================
@app.post("/api/agents/booking/{negotiation_id}/confirm")
def confirm_booking(
    negotiation_id: str,
    db: Session = Depends(get_db)
):
    agent = BookingAgent(db)

    return agent.create_booking(negotiation_id)
