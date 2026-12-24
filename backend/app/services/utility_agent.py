import numpy as np

from app.services.genetic_optimizer import GeneticPortfolioOptimizer
from app.services.expert_system import evaluate_portfolio


# ==========================================================
# USER PREFERENCE PROFILES
# ==========================================================

PREFERENCE_PROFILES = {

    "conservative": {
        "sharpe": 0.20,
        "volatility": 0.45,
        "diversification": 0.30,
        "annual_return": 0.05
    },

    "balanced": {
        "sharpe": 0.35,
        "volatility": 0.30,
        "diversification": 0.20,
        "annual_return": 0.15
    },

    "aggressive": {
        "sharpe": 0.25,
        "volatility": 0.15,
        "diversification": 0.10,
        "annual_return": 0.50
    }

}


# ==========================================================
# VOLATILITY-FOCUSED GENETIC ALGORITHM
# ==========================================================

class VolatilityPortfolioOptimizer(GeneticPortfolioOptimizer):

    """
    Reuse the existing Genetic Algorithm while replacing
    its objective function with historical volatility
    minimisation.
    """

    def fitness(self, chromosome):

        metrics = self.calculate_metrics(chromosome)

        volatility = metrics["volatility"]

        if not np.isfinite(volatility):
            return float("-inf")

        # Existing GA maximises fitness.
        # Maximising negative volatility minimises volatility.

        return -float(volatility)


# ==========================================================
# UTILITY-BASED INTELLIGENT AGENT
# ==========================================================

class UtilityPortfolioAgent:

    """
    Evaluate alternative simulated portfolio allocations
    using a preference-specific utility function.

    No actual holdings are modified.
    No trades are executed.
    """

    def __init__(
        self,
        optimizer,
        tickers,
        sectors,
        profile="balanced"
    ):

        self.optimizer = optimizer

        self.tickers = list(tickers)

        self.sectors = list(sectors)

        self.profile = profile.strip().lower()

        self.num_assets = optimizer.num_assets

        if self.profile not in PREFERENCE_PROFILES:

            raise ValueError(
                "Invalid preference profile."
            )

        if len(self.tickers) != self.num_assets:

            raise ValueError(
                "Ticker count does not match asset count."
            )

        if len(self.sectors) != self.num_assets:

            raise ValueError(
                "Sector count does not match asset count."
            )

        self.preferences = PREFERENCE_PROFILES[
            self.profile
        ].copy()


    # ------------------------------------------------------
    # Generate available actions
    # ------------------------------------------------------

    def generate_actions(self):

        # Action 1: Maintain actual current allocation

        current_weights = (
            self.optimizer.current_weights.copy()
        )

        # Action 2: Existing Sharpe-optimising GA

        ga_result = self.optimizer.optimize()

        ga_weights = np.array(
            ga_result["optimized_weights"],
            dtype=float
        )

        # Action 3: Equal-weight allocation

        equal_weights = (
            np.ones(self.num_assets)
            / self.num_assets
        )

        # Action 4: Volatility-focused allocation

        volatility_optimizer = (
            VolatilityPortfolioOptimizer(

                returns=self.optimizer.returns,

                current_weights=current_weights,

                population_size=(
                    self.optimizer.population_size
                ),

                generations=(
                    self.optimizer.generations
                ),

                mutation_rate=(
                    self.optimizer.mutation_rate
                ),

                risk_free_rate=(
                    self.optimizer.risk_free_rate
                ),

                seed=42
            )
        )

        volatility_result = (
            volatility_optimizer.optimize()
        )

        volatility_weights = np.array(

            volatility_result["optimized_weights"],

            dtype=float
        )

        return [

            {
                "id": "maintain",
                "name": "Maintain current allocation",
                "weights": current_weights
            },

            {
                "id": "ga_optimized",
                "name": "Sharpe-optimised allocation",
                "weights": ga_weights
            },

            {
                "id": "equal_weight",
                "name": "Equal-weight allocation",
                "weights": equal_weights
            },

            {
                "id": "low_volatility",
                "name": "Volatility-focused allocation",
                "weights": volatility_weights
            }

        ]


    # ------------------------------------------------------
    # Allocation-based diversification
    # ------------------------------------------------------

    def calculate_diversification(self, weights):

        """
        Normalised allocation diversification using
        the Herfindahl-Hirschman concentration index.

        0   = concentrated in one asset.
        100 = equal allocation across all assets.
        """

        weights = np.asarray(
            weights,
            dtype=float
        )

        hhi = float(
            np.sum(weights ** 2)
        )

        minimum_hhi = (
            1.0 / self.num_assets
        )

        score = (
            (1.0 - hhi)
            / (1.0 - minimum_hhi)
        ) * 100

        return float(
            np.clip(score, 0, 100)
        )


    # ------------------------------------------------------
    # Sector exposure for expert system
    # ------------------------------------------------------

    def calculate_sector_exposure(self, weights):

        exposure = {}

        for sector, weight in zip(
            self.sectors,
            weights
        ):

            if weight <= 1e-10:
                continue

            sector = sector or "Unknown"

            exposure[sector] = (
                exposure.get(sector, 0.0)
                + float(weight * 100)
            )

        return exposure


    # ------------------------------------------------------
    # Correlation-based diversification
    # ------------------------------------------------------

    def calculate_correlation_diversification(
        self,
        weights
    ):

        """
        Preserve the existing expert system's
        correlation-based diversification concept.

        This is separate from the allocation-based
        diversification used by the utility function.
        """

        active = np.asarray(weights) > 1e-8

        active_returns = (
            self.optimizer.returns[:, active]
        )

        n = active_returns.shape[1]

        if n <= 1:
            return 0.0

        # Correlation is undefined for constant returns.

        if np.any(
            np.std(active_returns, axis=0) <= 1e-10
        ):
            return None

        correlation_matrix = np.corrcoef(
            active_returns,
            rowvar=False
        )

        if not np.isfinite(
            correlation_matrix
        ).all():
            return None

        upper_triangle = np.triu_indices(
            n,
            k=1
        )

        average_correlation = float(
            np.mean(
                correlation_matrix[upper_triangle]
            )
        )

        return float(
            (1.0 - average_correlation) * 100
        )


    # ------------------------------------------------------
    # Evaluate each action
    # ------------------------------------------------------

    def evaluate_action(self, action):

        weights = np.asarray(
            action["weights"],
            dtype=float
        )

        if (
            weights.shape != (self.num_assets,)
            or not np.isfinite(weights).all()
            or np.any(weights < -1e-8)
            or not np.isclose(
                weights.sum(),
                1.0
            )
        ):

            raise ValueError(
                "Invalid candidate allocation."
            )

        # Existing portfolio is preserved as the baseline,
        # even if it exceeds the candidate allocation cap.

        if action["id"] != "maintain":

            if np.any(
                weights >
                self.optimizer.max_weight + 1e-8
            ):

                raise ValueError(
                    "Candidate exceeds allocation limit."
                )

        metrics = (
            self.optimizer.calculate_metrics(
                weights
            )
        )

        metrics["diversification"] = (
            self.calculate_diversification(
                weights
            )
        )

        # Do not assign invented scores to unavailable
        # or undefined historical metrics.

        for criterion, value in metrics.items():

            if value is None or not np.isfinite(value):

                raise ValueError(
                    f"{criterion} is unavailable for "
                    f"{action['name']}."
                )

        sector_exposure = (
            self.calculate_sector_exposure(
                weights
            )
        )

        correlation_diversification = (
            self.calculate_correlation_diversification(
                weights
            )
        )

        # Reuse the existing forward-chaining system.

        expert_assessment = evaluate_portfolio(

            sharpe=metrics["sharpe"],

            volatility=metrics["volatility"],

            diversification=(
                correlation_diversification
            ),

            sector_allocation=sector_exposure,

            weight_basis=(
                "market-value portfolio weights"
                if action["id"] == "maintain"
                else "simulated allocation weights"
            )
        )

        return {

            "id": action["id"],

            "name": action["name"],

            "allocation": {

                ticker: round(
                    float(weight * 100),
                    4
                )

                for ticker, weight in zip(
                    self.tickers,
                    weights
                )
            },

            "metrics": metrics,

            "sector_allocation": {
                sector: round(value, 4)
                for sector, value
                in sector_exposure.items()
            },

            "expert_assessment": expert_assessment

        }


    # ------------------------------------------------------
    # Utility score normalisation
    # ------------------------------------------------------

    def normalize_metric(
        self,
        value,
        minimum,
        maximum,
        higher_is_better=True
    ):

        """
        Scale a criterion to the range 0-100.

        If all candidates have the same metric value,
        assign a neutral score of 50 to all candidates.
        """

        if abs(maximum - minimum) <= 1e-10:

            return 50.0

        normalized = (
            (value - minimum)
            / (maximum - minimum)
        )

        if not higher_is_better:

            normalized = 1.0 - normalized

        return float(
            np.clip(
                normalized * 100,
                0,
                100
            )
        )


    # ------------------------------------------------------
    # Calculate utility scores
    # ------------------------------------------------------

    def calculate_utilities(self, candidates):

        criteria = {

            "sharpe": True,

            "volatility": False,

            "diversification": True,

            "annual_return": True

        }

        # Determine metric ranges across all alternatives.

        metric_ranges = {}

        for criterion in criteria:

            values = [

                candidate["metrics"][criterion]

                for candidate in candidates

            ]

            metric_ranges[criterion] = (

                min(values),

                max(values)

            )

        for candidate in candidates:

            scores = {}

            contributions = {}

            for criterion, direction in (
                criteria.items()
            ):

                minimum, maximum = (
                    metric_ranges[criterion]
                )

                score = self.normalize_metric(

                    value=(
                        candidate["metrics"][criterion]
                    ),

                    minimum=minimum,

                    maximum=maximum,

                    higher_is_better=direction
                )

                scores[criterion] = score

                contributions[criterion] = (

                    score
                    * self.preferences[criterion]

                )

            candidate["normalized_scores"] = scores

            candidate["utility_contributions"] = (
                contributions
            )

            candidate["utility_score"] = float(

                sum(contributions.values())

            )

        return candidates


    # ------------------------------------------------------
    # Rational decision selection
    # ------------------------------------------------------

    def decide(self):

        actions = self.generate_actions()

        candidates = [

            self.evaluate_action(action)

            for action in actions

        ]

        candidates = self.calculate_utilities(
            candidates
        )

        # Rank using unrounded scores.
        # Python's stable sort preserves original action
        # order for exact ties, favouring the baseline
        # if it is one of the tied highest options.

        ranked = sorted(

            candidates,

            key=lambda candidate:
                candidate["utility_score"],

            reverse=True
        )

        selected = ranked[0]

        baseline = next(

            candidate

            for candidate in ranked

            if candidate["id"] == "maintain"

        )

        utility_improvement = (

            selected["utility_score"]
            - baseline["utility_score"]

        )

        for position, candidate in enumerate(
            ranked,
            start=1
        ):

            candidate["rank"] = position

        return {

            "agent": (
                "Utility-Based Intelligent Agent"
            ),

            "profile": self.profile,

            "preference_weights": self.preferences,

            "selected_action": selected,

            "alternative_actions": ranked,

            "current_utility": (
                baseline["utility_score"]
            ),

            "utility_improvement": (
                utility_improvement
            ),

            "actions_evaluated": len(ranked),

            "normalization": (
                "Candidate-relative min-max scaling "
                "to 0-100"
            ),

            "diversification_method": (
                "Normalised allocation concentration "
                "(HHI-based)"
            ),

            "max_candidate_weight_pct": (
                self.optimizer.max_weight * 100
            ),

            "risk_free_rate": (
                self.optimizer.risk_free_rate
            ),

            "explanation": (

                f"{selected['name']} achieved the "
                f"highest utility score of "
                f"{selected['utility_score']:.2f}/100 "
                f"under the {self.profile} "
                f"preference profile."

            ),

            "simulation_only": True,

            "limitations": [

                "All scores are relative to the "
                "alternatives evaluated in this run.",

                "Results are based on historical data "
                "and do not establish future performance.",

                "Preference weights are illustrative "
                "and configurable.",

                "The volatility-focused GA does not "
                "guarantee a global minimum.",

                "Expert-system conclusions are "
                "explanatory and are not hard filters "
                "on the utility ranking.",

                "Transaction costs and taxes are "
                "not included."

            ]

        }