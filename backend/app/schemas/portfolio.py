from pydantic import (
    BaseModel,
    Field,
    StringConstraints,
    field_validator
)
from datetime import datetime
from typing import Annotated, List, Optional


NonBlankString = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=1
    )
]


class HoldingCreate(BaseModel):
    ticker: NonBlankString
    company_name: Optional[str] = None

    quantity: float = Field(
        gt=0,
        allow_inf_nan=False
    )

    buy_price: float = Field(
        gt=0,
        allow_inf_nan=False
    )

    @field_validator(
        "quantity",
        "buy_price",
        mode="before"
    )
    @classmethod
    def reject_boolean(cls, value):
        if isinstance(value, bool):
            raise ValueError(
                "Expected a positive number"
            )

        return value


class HoldingResponse(BaseModel):
    id: int
    ticker: str
    company_name: Optional[str]
    quantity: float
    buy_price: float
    added_at: datetime

    class Config:
        from_attributes = True


class PortfolioCreate(BaseModel):
    name: NonBlankString


class PortfolioResponse(BaseModel):
    id: int
    name: str
    created_at: datetime

    holdings: List[HoldingResponse] = Field(
        default_factory=list
    )

    class Config:
        from_attributes = True