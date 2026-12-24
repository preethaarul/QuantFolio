import unittest
from types import SimpleNamespace

import numpy as np
from pydantic import ValidationError

from app.schemas.portfolio import (
    HoldingCreate,
    PortfolioCreate
)

from app.services.genetic_optimizer import (
    GeneticPortfolioOptimizer
)

from evaluation.evaluate_ai import (
    load_returns,
    evaluate_expert,
    evaluate_agent
)


class QuantfolioRegressionTests(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        data, _ = load_returns(
            SimpleNamespace(
                returns_csv=None,
                historical=False
            )
        )

        cls.returns = data.iloc[:350].to_numpy()

    # Test 1: Valid holding
    def test_valid_holding(self):

        holding = HoldingCreate(
            ticker=" INFY ",
            quantity=2.5,
            buy_price="1400"
        )

        self.assertEqual(
            holding.ticker,
            "INFY"
        )

        self.assertEqual(
            holding.quantity,
            2.5
        )

        self.assertEqual(
            holding.buy_price,
            1400
        )

    # Test 2: Invalid holding inputs
    def test_invalid_holdings(self):

        valid = {
            "ticker": "INFY",
            "quantity": 10,
            "buy_price": 1400
        }

        for field in ("quantity", "buy_price"):

            for bad in (
                0,
                -1,
                float("nan"),
                float("inf"),
                True
            ):

                with self.subTest(
                    field=field,
                    value=bad
                ):

                    with self.assertRaises(
                        ValidationError
                    ):

                        HoldingCreate(
                            **{**valid, field: bad}
                        )

        with self.assertRaises(ValidationError):

            HoldingCreate(
                **{**valid, "ticker": "   "}
            )

    # Test 3: Blank portfolio name
    def test_blank_portfolio_name(self):

        with self.assertRaises(ValidationError):

            PortfolioCreate(name="  ")

    # Test 4: GA constraints and reproducibility
    def test_ga_constraints_and_reproducibility(self):

        def run():

            return GeneticPortfolioOptimizer(
                self.returns[:, :2],
                [0.9, 0.1],
                population_size=12,
                generations=15,
                seed=42
            ).optimize()

        result = run()
        repeat = run()

        w = np.array(
            result["optimized_weights"]
        )

        # Finite weights
        self.assertTrue(
            np.isfinite(w).all()
        )

        # Non-negative allocations
        self.assertTrue(
            np.all(w >= -1e-8)
        )

        # Maximum allocation: 60% for two assets
        self.assertTrue(
            np.all(w <= 0.60 + 1e-8)
        )

        # Allocation totals 100%
        self.assertAlmostEqual(
            w.sum(),
            1.0
        )

        # Actual current allocation is preserved
        np.testing.assert_allclose(
            result["current_weights"],
            [0.9, 0.1]
        )

        # Identical seed produces identical result
        np.testing.assert_allclose(
            w,
            repeat["optimized_weights"]
        )

        # Correct convergence history length
        self.assertEqual(
            len(result["convergence"]),
            16
        )

        # Best fitness must not decrease
        self.assertTrue(
            np.all(
                np.diff([
                    p["fitness"]
                    for p in result["convergence"]
                ]) >= -1e-8
            )
        )

    # Test 5: Single-stock portfolio rejection
    def test_ga_single_stock(self):

        with self.assertRaises(ValueError):

            GeneticPortfolioOptimizer(
                self.returns[:, :1],
                [1.0]
            )

    # Test 6: Expert system rules
    def test_expert_rules(self):

        cases = evaluate_expert()

        self.assertEqual(
            len(cases),
            21
        )

        self.assertTrue(
            cases["passed"].all()
        )

    # Test 7: Utility-based decision agent
    def test_decision_agent(self):

        cases = evaluate_agent(
            self.returns
        )

        self.assertEqual(
            len(cases),
            12
        )


if __name__ == "__main__":
    unittest.main()