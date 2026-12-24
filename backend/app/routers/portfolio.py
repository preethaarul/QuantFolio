import math

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List

from app.database import get_db
from app.models.portfolio import Portfolio, Holding
from app.models.user import User
from app.routers.auth import get_current_user
from app.schemas.portfolio import (
    PortfolioCreate,
    PortfolioResponse,
    HoldingCreate,
    HoldingResponse
)

router = APIRouter()


# ── Create portfolio ───────────────────────────────────

@router.post("/", response_model=PortfolioResponse)
def create_portfolio(
    portfolio: PortfolioCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Validate portfolio name
    name = portfolio.name.strip()

    if not name:
        raise HTTPException(
            status_code=400,
            detail="Portfolio name cannot be empty"
        )

    new_portfolio = Portfolio(
        name=name,
        user_id=current_user.id
    )

    db.add(new_portfolio)
    db.commit()
    db.refresh(new_portfolio)

    return new_portfolio


# ── Get all portfolios ─────────────────────────────────

@router.get("/", response_model=List[PortfolioResponse])
def get_portfolios(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return db.query(Portfolio).filter(
        Portfolio.user_id == current_user.id
    ).all()


# ── Add holding ────────────────────────────────────────

@router.post("/{portfolio_id}/holdings", response_model=HoldingResponse)
def add_holding(
    portfolio_id: int,
    holding: HoldingCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Verify portfolio ownership
    portfolio = db.query(Portfolio).filter(
        Portfolio.id == portfolio_id,
        Portfolio.user_id == current_user.id
    ).first()

    if not portfolio:
        raise HTTPException(
            status_code=404,
            detail="Portfolio not found"
        )

    # Validate quantity
    if (
        not math.isfinite(holding.quantity)
        or holding.quantity <= 0
    ):
        raise HTTPException(
            status_code=400,
            detail="Quantity must be a positive, finite number"
        )

    # Validate buy price
    if (
        not math.isfinite(holding.buy_price)
        or holding.buy_price <= 0
    ):
        raise HTTPException(
            status_code=400,
            detail="Buy price must be a positive, finite number"
        )

    # Prevent invalid or overflowing holding values
    if not math.isfinite(
        holding.quantity * holding.buy_price
    ):
        raise HTTPException(
            status_code=400,
            detail="Holding value is too large"
        )

    # Validate and normalise ticker
    ticker = holding.ticker.strip().upper()

    if not ticker:
        raise HTTPException(
            status_code=400,
            detail="Stock ticker cannot be empty"
        )

    # Company name remains optional
    company_name = (
        holding.company_name.strip()
        if holding.company_name
        else None
    )

    new_holding = Holding(
        portfolio_id=portfolio_id,
        ticker=ticker,
        company_name=company_name,
        quantity=holding.quantity,
        buy_price=holding.buy_price
    )

    db.add(new_holding)
    db.commit()
    db.refresh(new_holding)

    return new_holding


# ── Get holdings ───────────────────────────────────────

@router.get("/{portfolio_id}/holdings", response_model=List[HoldingResponse])
def get_holdings(
    portfolio_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Verify portfolio ownership
    portfolio = db.query(Portfolio).filter(
        Portfolio.id == portfolio_id,
        Portfolio.user_id == current_user.id
    ).first()

    if not portfolio:
        raise HTTPException(
            status_code=404,
            detail="Portfolio not found"
        )

    return portfolio.holdings


# ── Delete holding ─────────────────────────────────────

@router.delete("/{portfolio_id}/holdings/{holding_id}")
def delete_holding(
    portfolio_id: int,
    holding_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Verify portfolio ownership before deleting holdings
    portfolio = db.query(Portfolio).filter(
        Portfolio.id == portfolio_id,
        Portfolio.user_id == current_user.id
    ).first()

    if not portfolio:
        raise HTTPException(
            status_code=404,
            detail="Portfolio not found"
        )

    # Verify holding belongs to the authorised portfolio
    holding = db.query(Holding).filter(
        Holding.id == holding_id,
        Holding.portfolio_id == portfolio_id
    ).first()

    if not holding:
        raise HTTPException(
            status_code=404,
            detail="Holding not found"
        )

    db.delete(holding)
    db.commit()

    return {"message": "Holding deleted"}