
import math


# ==========================================================
# KNOWLEDGE BASE
# ==========================================================

RULES = [
    {
        "id": "R1",
        "all_of": ["sector_threshold_exceeded"],
        "conclusion": "sector_concentration_risk",
        "explanation": (
            "Sector exposure exceeds the configured "
            "concentration threshold."
        )
    },
    {
        "id": "R2",
        "all_of": ["negative_sharpe"],
        "conclusion": "weak_risk_adjusted_performance",
        "explanation": (
            "Historical risk-adjusted performance is negative."
        )
    },
    {
        "id": "R3",
        "all_of": ["high_volatility"],
        "conclusion": "volatility_risk",
        "explanation": (
            "Historical annualised volatility exceeds "
            "the configured threshold."
        )
    },
    {
        "id": "R4",
        "all_of": ["low_diversification"],
        "conclusion": "diversification_risk",
        "explanation": (
            "The correlation-based diversification score "
            "indicates limited diversification."
        )
    },
    {
        "id": "R5",
        "all_of": [
            "sector_concentration_risk",
            "weak_risk_adjusted_performance"
        ],
        "conclusion": "combined_risk",
        "explanation": (
            "Sector concentration and weak historical "
            "risk-adjusted performance coexist."
        )
    },
    {
        "id": "R6",
        "all_of": [
            "volatility_risk",
            "diversification_risk"
        ],
        "conclusion": "combined_risk",
        "explanation": (
            "Elevated volatility and limited diversification "
            "coexist."
        )
    },
    {
        "id": "R7",
        "any_of": [
            "sector_concentration_risk",
            "weak_risk_adjusted_performance",
            "volatility_risk",
            "diversification_risk"
        ],
        "conclusion": "optimization_review",
        "explanation": (
            "One or more risk indicators justify evaluating "
            "alternative simulated allocations."
        )
    },
    {
        "id": "R8",
        "all_of": [
            "combined_risk",
            "optimization_review"
        ],
        "conclusion": "priority_review",
        "explanation": (
            "Multiple related risk indicators justify "
            "a higher-priority simulation review."
        )
    }
]


# ==========================================================
# CONFIGURABLE THRESHOLDS
# ==========================================================

SECTOR_THRESHOLD = 40.0
VOLATILITY_THRESHOLD = 25.0
DIVERSIFICATION_THRESHOLD = 40.0
SHARPE_THRESHOLD = 0.0


def valid_number(value):
    """
    Convert a numeric input to a finite float.
    Missing or invalid data is treated as unknown.
    """
    try:
        number = float(value)

        if math.isfinite(number):
            return number

    except (ValueError, TypeError):
        pass

    return None


# ==========================================================
# FORWARD-CHAINING INFERENCE ENGINE
# ==========================================================

def forward_chain(initial_facts):
    """
    Apply inference rules repeatedly until no new
    facts can be derived.
    """

    facts = set(initial_facts)
    trace = []
    inference_round = 0

    while True:

        inference_round += 1

        # Rules in each round use facts available
        # at the beginning of that round.
        known_facts = facts.copy()
        new_facts = set()

        for rule in RULES:

            conclusion = rule["conclusion"]

            # Prevent repeated conclusions
            if conclusion in facts or conclusion in new_facts:
                continue

            all_conditions = rule.get("all_of", [])
            any_conditions = rule.get("any_of", [])

            # AND-based rule matching
            all_satisfied = all(
                condition in known_facts
                for condition in all_conditions
            )

            # OR-based rule matching
            any_satisfied = (
                not any_conditions
                or any(
                    condition in known_facts
                    for condition in any_conditions
                )
            )

            if all_satisfied and any_satisfied:

                new_facts.add(conclusion)

                matched_conditions = all_conditions + [
                    condition
                    for condition in any_conditions
                    if condition in known_facts
                ]

                trace.append({
                    "round": inference_round,
                    "rule_id": rule["id"],
                    "premises": matched_conditions,
                    "conclusion": conclusion,
                    "explanation": rule["explanation"]
                })

        # Stop when no additional facts can be inferred.
        if not new_facts:
            break

        facts.update(new_facts)

    return {
        "final_facts": sorted(facts),

        "derived_facts": sorted(
            facts - set(initial_facts)
        ),

        "reasoning_trace": trace,

        "inference_rounds": inference_round - 1,

        "rules_triggered": len(trace)
    }


# ==========================================================
# PORTFOLIO EXPERT SYSTEM
# ==========================================================

def evaluate_portfolio(
    sharpe,
    volatility,
    diversification,
    sector_allocation,
    weight_basis="cost-basis portfolio weights"
):
    """
    Convert existing portfolio metrics into symbolic facts,
    execute forward chaining, and return conclusions.
    """

    sharpe = valid_number(sharpe)
    volatility = valid_number(volatility)
    diversification = valid_number(diversification)

    initial_facts = set()
    observations = []
    limitations = []

    # ------------------------------------------------------
    # Observation 1: Sector concentration
    # ------------------------------------------------------

    known_sectors = {}
    unknown_sector_present = False

    for sector, value in (sector_allocation or {}).items():

        exposure = valid_number(value)

        if exposure is None:
            unknown_sector_present = True
            continue

        if sector.strip().lower() in {
            "others", "unknown", "unassigned"
        }:
            if exposure > 0:
                unknown_sector_present = True
            continue

        known_sectors[sector] = exposure

    largest_sector = None
    largest_exposure = None

    if known_sectors:

        largest_sector = max(
            known_sectors,
            key=known_sectors.get
        )

        largest_exposure = known_sectors[largest_sector]

    sector_triggered = (
        None if largest_exposure is None
        else largest_exposure > SECTOR_THRESHOLD
    )

    if unknown_sector_present:

        limitations.append(
            "Some sector exposure could not be classified."
        )

        if sector_triggered is not True:
            sector_triggered = None

    if sector_triggered is True:
        initial_facts.add("sector_threshold_exceeded")

    observations.append({
        "metric": "Largest known sector exposure",
        "value": (
            f"{largest_sector}: {largest_exposure:.1f}%"
            if largest_exposure is not None
            else "Unavailable"
        ),
        "condition": f"> {SECTOR_THRESHOLD:.0f}%",
        "triggered": sector_triggered
    })

    # ------------------------------------------------------
    # Observation 2: Sharpe ratio
    # ------------------------------------------------------

    sharpe_triggered = (
        None if sharpe is None
        else sharpe < SHARPE_THRESHOLD
    )

    if sharpe_triggered is True:
        initial_facts.add("negative_sharpe")

    observations.append({
        "metric": "Historical Sharpe ratio",
        "value": (
            f"{sharpe:.2f}"
            if sharpe is not None
            else "Unavailable"
        ),
        "condition": "< 0",
        "triggered": sharpe_triggered
    })

    # ------------------------------------------------------
    # Observation 3: Volatility
    # ------------------------------------------------------

    volatility_triggered = (
        None if volatility is None
        else volatility >= VOLATILITY_THRESHOLD
    )

    if volatility_triggered is True:
        initial_facts.add("high_volatility")

    observations.append({
        "metric": "Annualised historical volatility",
        "value": (
            f"{volatility:.2f}%"
            if volatility is not None
            else "Unavailable"
        ),
        "condition": f">= {VOLATILITY_THRESHOLD:.0f}%",
        "triggered": volatility_triggered
    })

    # ------------------------------------------------------
    # Observation 4: Diversification
    # ------------------------------------------------------

    diversification_triggered = (
        None if diversification is None
        else diversification <= DIVERSIFICATION_THRESHOLD
    )

    if diversification_triggered is True:
        initial_facts.add("low_diversification")

    observations.append({
        "metric": "Diversification score",
        "value": (
            f"{diversification:.1f}"
            if diversification is not None
            else "Unavailable"
        ),
        "condition": f"<= {DIVERSIFICATION_THRESHOLD:.0f}",
        "triggered": diversification_triggered
    })

    # ------------------------------------------------------
    # Execute the inference engine
    # ------------------------------------------------------

    inference = forward_chain(initial_facts)

    final_facts = inference["final_facts"]

    incomplete_data = any(
        observation["triggered"] is None
        for observation in observations
    )

    if "priority_review" in final_facts:

        status = "PRIORITY_REVIEW"

        conclusion = (
            "Multiple related risk indicators were inferred. "
            "A higher-priority simulation review is suggested "
            "under the configured rules."
        )

    elif "optimization_review" in final_facts:

        status = "REVIEW"

        conclusion = (
            "At least one configured risk condition was "
            "identified. Alternative simulated allocations "
            "can be evaluated."
        )

    elif incomplete_data:

        status = "INSUFFICIENT_DATA"

        conclusion = (
            "Some required observations are unavailable. "
            "The system cannot complete all rule checks."
        )

    else:

        status = "NO_RULES_TRIGGERED"

        conclusion = (
            "None of the configured risk rules were triggered. "
            "This does not establish that the portfolio is risk-free."
        )

    if incomplete_data:

        limitations.append(
            "One or more rule checks could not be completed."
        )

    limitations.append(
        "Rule thresholds are illustrative and configurable."
    )

    limitations.append(
    "The assessment uses historical risk metrics and "
    f"{weight_basis}."
    )

    return {
        "method": "Forward Chaining Expert System",
        "knowledge_base_size": len(RULES),
        "observations": observations,
        "initial_facts": sorted(initial_facts),
        "derived_facts": inference["derived_facts"],
        "reasoning_trace": inference["reasoning_trace"],
        "inference_rounds": inference["inference_rounds"],
        "rules_triggered": inference["rules_triggered"],
        "status": status,
        "conclusion": conclusion,
        "limitations": limitations
    }
