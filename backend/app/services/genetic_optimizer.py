
import numpy as np


class GeneticPortfolioOptimizer:
    """
    Genetic Algorithm for finding portfolio allocations that
    maximise the historical annualised Sharpe ratio.

    Allocations are simulated only. No trades are executed.
    """

    def __init__(
        self,
        returns,
        current_weights,
        population_size=50,
        generations=100,
        mutation_rate=0.10,
        risk_free_rate=0.06,
        seed=42
    ):
        self.returns = np.asarray(returns, dtype=float)
        self.current_weights = np.asarray(
            current_weights, dtype=float
        )

        self.population_size = population_size
        self.generations = generations
        self.mutation_rate = mutation_rate
        self.risk_free_rate = risk_free_rate

        self.rng = np.random.default_rng(seed)

        if self.returns.ndim != 2:
            raise ValueError("Returns must be a 2D matrix.")

        self.num_assets = self.returns.shape[1]

        if self.num_assets < 2:
            raise ValueError(
                "At least two distinct stocks are required."
            )

        if self.returns.shape[0] < 30:
            raise ValueError(
                "Insufficient historical return observations."
            )

        if not np.isfinite(self.returns).all():
            raise ValueError("Returns contain invalid values.")

        if self.current_weights.shape != (self.num_assets,):
            raise ValueError("Weights do not match assets.")

        if (
            not np.isfinite(self.current_weights).all()
            or np.any(self.current_weights < 0)
            or self.current_weights.sum() <= 0
        ):
            raise ValueError("Invalid current portfolio weights.")

        # Maximum allocation per stock for GA candidates
        self.max_weight = (
            0.60 if self.num_assets == 2 else 0.40
        )

        # Preserve actual current allocation for comparison
        self.current_weights = (
            self.current_weights / self.current_weights.sum()
        )

    
    def normalize(self, weights):
        """
        Repair candidate allocations so that:
        1. All weights are non-negative.
        2. All weights sum to 1.
        3. No stock exceeds the maximum allocation.
        """
        weights = np.clip(
            np.asarray(weights, dtype=float),
            0,
            None
        )

        repaired = np.zeros(self.num_assets)
        available = np.ones(self.num_assets, dtype=bool)

        while np.any(available):

            indices = np.where(available)[0]
            remaining = 1.0 - repaired.sum()

            active_weights = weights[indices]
            total = active_weights.sum()

            if total > 0:
                proposed = (
                    active_weights / total
                ) * remaining

            else:
                proposed = np.full(
                    len(indices),
                    remaining / len(indices)
                )

            exceeding = proposed > self.max_weight

            if not np.any(exceeding):
                repaired[indices] = proposed
                break

            capped_indices = indices[exceeding]

            repaired[capped_indices] = self.max_weight
            available[capped_indices] = False

        return repaired


    def calculate_metrics(self, weights):
        """
        Calculate historical Sharpe ratio, volatility
        and annualised mean return.
        """
        portfolio_returns = self.returns @ weights

        daily_mean = float(np.mean(portfolio_returns))
        daily_vol = float(
            np.std(portfolio_returns, ddof=1)
        )

        annual_return = daily_mean * 252
        annual_volatility = daily_vol * np.sqrt(252)

        if daily_vol <= 1e-10:
            sharpe = None
        else:
            daily_risk_free = self.risk_free_rate / 252

            sharpe = (
                (daily_mean - daily_risk_free)
                / daily_vol
                * np.sqrt(252)
            )

        return {
            "sharpe": (
                float(sharpe) if sharpe is not None else None
            ),
            "volatility": float(annual_volatility * 100),
            "annual_return": float(annual_return * 100)
        }

    def fitness(self, chromosome):
        """
        Fitness function: historical Sharpe ratio.
        """
        metrics = self.calculate_metrics(chromosome)

        if metrics["sharpe"] is None:
            return float("-inf")

        return metrics["sharpe"]

    def initialize_population(self):
        """
        Generate random valid portfolio allocations.

        Include the current portfolio and equal-weight
        portfolio as initial candidates.
        """
        population = self.rng.dirichlet(
            np.ones(self.num_assets),
            size=self.population_size
        )

        population[0] = self.current_weights.copy()

        population[1] = (
            np.ones(self.num_assets) / self.num_assets
        )

        return np.array([
    self.normalize(individual)
    for individual in population
])

    def selection(self, population, fitness_scores):
        """
        Tournament selection.
        Select the best candidate from three random
        individuals.
        """
        candidates = self.rng.choice(
            len(population),
            size=3,
            replace=False
        )

        winner = candidates[
            np.argmax(fitness_scores[candidates])
        ]

        return population[winner].copy()

    def crossover(self, parent1, parent2):
        """
        Arithmetic crossover between two portfolios.
        """
        alpha = self.rng.random()

        child = (
            alpha * parent1
            + (1 - alpha) * parent2
        )

        return self.normalize(child)

    def mutate(self, chromosome):
        """
        Randomly modify allocation weights to explore
        new solutions.
        """
        child = chromosome.copy()

        for i in range(self.num_assets):
            if self.rng.random() < self.mutation_rate:
                child[i] += self.rng.normal(0, 0.10)

        return self.normalize(child)

    def optimize(self):
        """
        Execute the Genetic Algorithm.
        """
        population = self.initialize_population()

        best_weights = None
        best_fitness = float("-inf")
        convergence = []

        for generation in range(self.generations + 1):

            fitness_scores = np.array([
                self.fitness(individual)
                for individual in population
            ])

            best_index = int(np.argmax(fitness_scores))

            generation_best = fitness_scores[best_index]

            if generation_best > best_fitness:
                best_fitness = float(generation_best)

                best_weights = population[
                    best_index
                ].copy()

            if best_weights is None:
                raise ValueError(
                    "No valid portfolio fitness could be calculated."
                )

            convergence.append({
                "generation": generation,
                "fitness": round(best_fitness, 6)
            })

            if generation == self.generations:
                break

            # Elitism: preserve the two best individuals.
            elite_indices = np.argsort(
                fitness_scores
            )[-2:]

            new_population = [
                population[i].copy()
                for i in elite_indices
            ]

            # Generate remaining individuals.
            while len(new_population) < self.population_size:

                parent1 = self.selection(
                    population, fitness_scores
                )

                parent2 = self.selection(
                    population, fitness_scores
                )

                child = self.crossover(parent1, parent2)
                child = self.mutate(child)

                new_population.append(child)

            population = np.array(new_population)

        current_metrics = self.calculate_metrics(
            self.current_weights
        )

        optimized_metrics = self.calculate_metrics(
            best_weights
        )

        equal_weight_metrics = self.calculate_metrics(
            np.ones(self.num_assets) / self.num_assets
        )

        return {
            "current_weights":
                self.current_weights.tolist(),

            "optimized_weights":
                best_weights.tolist(),

            "current_metrics":
                current_metrics,

            "optimized_metrics":
                optimized_metrics,

            "equal_weight_metrics":
                equal_weight_metrics,

            "best_fitness":
                best_fitness,

            "convergence":
                convergence,

            "population_size":
                self.population_size,

            "generations":
                self.generations,

            "mutation_rate":
                self.mutation_rate,

            "risk_free_rate":
                self.risk_free_rate
        }
