"""Quantfolio Phase 4: standalone, reproducible AI experiments.

Run from backend: python -m evaluation.evaluate_ai
Real historical data: python -m evaluation.evaluate_ai --historical
Replay: python -m evaluation.evaluate_ai --returns-csv path/to/returns.csv
No database writes, API calls to Quantfolio, or trades.
"""
import argparse
import itertools
import json
from pathlib import Path
from time import perf_counter

import numpy as np
import pandas as pd

from app.services.genetic_optimizer import GeneticPortfolioOptimizer
from app.services.expert_system import evaluate_portfolio, RULES
from app.services.utility_agent import UtilityPortfolioAgent

TICKERS = ["INFY", "HDFCBANK", "ICICIBANK", "ITC", "RELIANCE"]
SECTORS = ["Information Technology", "Financial Services",
           "Financial Services", "FMCG", "Energy"]
CURRENT = np.array([0.26, 0.30, 0.31, 0.04, 0.09])
SEEDS = [42, 43, 44, 45, 46]
START, END = "2024-01-01", "2026-01-01"  # end exclusive
POPULATION, GENERATIONS, RF = 50, 100, 0.06
MUTATION = 0.10
PROFILES = {
    "conservative": dict(sharpe=.20, volatility=.45, diversification=.30, annual_return=.05),
    "balanced": dict(sharpe=.35, volatility=.30, diversification=.20, annual_return=.15),
    "aggressive": dict(sharpe=.25, volatility=.15, diversification=.10, annual_return=.50),
}
ACTIONS = ["maintain", "ga_optimized", "equal_weight", "low_volatility"]


def load_returns(args):
    if args.returns_csv:
        data = pd.read_csv(args.returns_csv, index_col=0, parse_dates=True)
        mode = "replay"
    elif args.historical:
        import yfinance as yf
        symbols = [t + ".NS" for t in TICKERS]
        raw = yf.download(symbols, start=START, end=END,
                          auto_adjust=True, progress=False)
        if raw.empty:
            raise RuntimeError("No prices downloaded. Check connectivity and retry.")
        close = raw["Close"].reindex(columns=symbols)
        close.columns = TICKERS
        # Drop days with unavailable returns; do not forward-fill missing prices.
        data = close.pct_change(fill_method=None).dropna(how="any")
        mode = "historical"
    else:
        # Artificial common factor + stock-specific noise for repeatable smoke tests.
        rng = np.random.default_rng(2026)
        n = 500
        market = rng.normal(0, .009, (n, 1))
        noise = rng.normal(0, 1, (n, len(TICKERS)))
        daily = (market * np.array([1.2, .8, 1.0, .4, 1.1])
                 + noise * np.array([.014, .010, .012, .007, .015])
                 + np.array([.0003, .0006, .0008, .00015, .0004]))
        data = pd.DataFrame(daily, columns=TICKERS,
                            index=pd.bdate_range("2024-01-01", periods=n))
        mode = "synthetic"
    if not set(TICKERS).issubset(data.columns):
        raise ValueError("Return data must contain: " + ", ".join(TICKERS))
    data = data[TICKERS].sort_index()
    if not isinstance(data.index, pd.DatetimeIndex) or data.index.hasnans:
        raise ValueError("The first CSV column must contain valid dates.")
    if data.index.has_duplicates or not np.isfinite(data.to_numpy(dtype=float)).all():
        raise ValueError("Duplicate dates or missing/non-finite returns.")
    if len(data) < 100:
        raise ValueError("At least 100 aligned daily observations required.")
    return data, mode


def make_optimizer(returns, seed=42, mutation=MUTATION, current=CURRENT):
    return GeneticPortfolioOptimizer(
        returns=returns, current_weights=current, population_size=POPULATION,
        generations=GENERATIONS, mutation_rate=mutation,
        risk_free_rate=RF, seed=seed)


def check_weights(weights, cap):
    w = np.asarray(weights, dtype=float)
    assert np.isfinite(w).all()
    assert np.all(w >= -1e-8)
    assert np.isclose(w.sum(), 1.0, atol=1e-8)
    assert np.all(w <= cap + 1e-8)


def random_search(opt):
    # Match GA's initial population and full number of fitness evaluations.
    start = perf_counter()
    best, best_score = None, -np.inf
    for w in opt.initialize_population():
        score = opt.fitness(w)
        if score > best_score:
            best, best_score = w.copy(), score
    for _ in range(opt.population_size * opt.generations):
        w = opt.normalize(opt.rng.dirichlet(np.ones(opt.num_assets)))
        score = opt.fitness(w)
        if score > best_score:
            best, best_score = w.copy(), score
    if best is None:
        raise ValueError("Random search produced no valid fitness.")
    return best, perf_counter() - start


def evaluate_ga(train, test):
    rows, convergence, sensitivity = [], [], []
    test_opt = make_optimizer(test)
    for seed in SEEDS:
        opt = make_optimizer(train, seed)
        start = perf_counter()
        result = opt.optimize()
        runtime = perf_counter() - start
        ga = np.array(result["optimized_weights"])
        check_weights(ga, opt.max_weight)
        trace = result["convergence"]
        fitness = np.array([p["fitness"] for p in trace])
        assert len(trace) == GENERATIONS + 1
        assert np.all(np.diff(fitness) >= -1e-8)
        assert np.isclose(fitness[-1], result["best_fitness"], atol=1e-6)
        for p in trace:
            convergence.append(dict(seed=seed, **p))
        random, random_time = random_search(make_optimizer(train, seed))
        check_weights(random, opt.max_weight)
        for name, w, seconds, evaluations in [
            ("Current", CURRENT, None, None),
            ("Equal weight", np.ones(len(CURRENT)) / len(CURRENT), None, None),
            ("Random search", random, random_time, POPULATION * (GENERATIONS + 1)),
            ("Genetic algorithm", ga, runtime, POPULATION * (GENERATIONS + 1)),
        ]:
            if name != "Current":
                check_weights(w, opt.max_weight)
            train_metrics = opt.calculate_metrics(w)
            test_metrics = test_opt.calculate_metrics(w)
            rows.append({
                "seed": seed, "method": name,
                "fitness_evaluations": evaluations, "runtime_seconds": seconds,
                **{"train_" + k: v for k, v in train_metrics.items()},
                **{"test_" + k: v for k, v in test_metrics.items()},
                **{f"weight_{t}": float(x) for t, x in zip(TICKERS, w)},
            })
        sensitivity.append(dict(seed=seed, mutation_rate=MUTATION,
                                train_sharpe=result["best_fitness"],
                                test_sharpe=test_opt.calculate_metrics(ga)["sharpe"],
                                runtime_seconds=runtime))
        print(f"  GA seed {seed}: train Sharpe={result['best_fitness']:.4f}")
    for rate in (.05, .20):
        for seed in SEEDS:
            opt = make_optimizer(train, seed, mutation=rate)
            start = perf_counter()
            result = opt.optimize()
            elapsed = perf_counter() - start
            w = result["optimized_weights"]
            check_weights(w, opt.max_weight)
            sensitivity.append(dict(seed=seed, mutation_rate=rate,
                                    train_sharpe=result["best_fitness"],
                                    test_sharpe=test_opt.calculate_metrics(w)["sharpe"],
                                    runtime_seconds=elapsed))
    # Two-stock cap and preservation of an actual baseline above the cap.
    two = make_optimizer(train[:, :2], current=np.array([.9, .1]))
    result = two.optimize()
    assert np.isclose(two.max_weight, .60)
    check_weights(result["optimized_weights"], .60)
    assert np.allclose(result["current_weights"], [.9, .1])
    return pd.DataFrame(rows), pd.DataFrame(convergence), pd.DataFrame(sensitivity)


def evaluate_expert():
    rows, coverage = [], set()

    def check(name, sharpe, vol, div, sectors, expected_rules, expected_status, rounds):
        result = evaluate_portfolio(sharpe=sharpe, volatility=vol,
                                    diversification=div, sector_allocation=sectors)
        trace = result["reasoning_trace"]
        actual_rules = {r["rule_id"] for r in trace}
        assert actual_rules == set(expected_rules), (name, actual_rules, expected_rules)
        assert result["status"] == expected_status, name
        assert result["inference_rounds"] == rounds, name
        assert result["rules_triggered"] == len(actual_rules), name
        # Each round's premises must have existed before that round started.
        known = set(result["initial_facts"])
        for i in range(1, rounds + 1):
            fired = [r for r in trace if r["round"] == i]
            for r in fired:
                assert set(r["premises"]) <= known, (name, r)
                assert r["conclusion"] not in known
            known.update(r["conclusion"] for r in fired)
        assert set(result["derived_facts"]) == known - set(result["initial_facts"])
        coverage.update(actual_rules)
        rows.append(dict(case=name, expected_status=expected_status,
                         actual_status=result["status"],
                         expected_rules=",".join(sorted(expected_rules)),
                         actual_rules=",".join(sorted(actual_rules)),
                         inference_rounds=rounds, passed=True))
        return result

    # All 16 combinations of the four independent threshold flags.
    for sector, sharpe, volatility, diversification in itertools.product([False, True], repeat=4):
        flags = [sector, sharpe, volatility, diversification]
        expected = [f"R{i+1}" for i, flag in enumerate(flags) if flag]
        combined = (sector and sharpe) or (volatility and diversification)
        # R5/R6 derive the same fact; R5 has priority when both match.
        if sector and sharpe:
            expected.append("R5")
        elif volatility and diversification:
            expected.append("R6")
        if any(flags):
            expected.append("R7")
        if combined:
            expected.append("R8")
        check("flags_" + "".join(str(int(x)) for x in flags),
              -.5 if sharpe else .5, 30 if volatility else 15,
              30 if diversification else 70,
              {"A": 60, "B": 20, "C": 20} if sector else {"A": 40, "B": 30, "C": 30},
              expected, "PRIORITY_REVIEW" if combined else
              "REVIEW" if any(flags) else "NO_RULES_TRIGGERED",
              3 if combined else 2 if any(flags) else 0)

    check("boundary_40_sector_0_sharpe_25_vol_40_div",
          0, 25, 40, {"A": 40, "B": 30, "C": 30},
          ["R3", "R4", "R6", "R7", "R8"], "PRIORITY_REVIEW", 3)
    check("missing_sharpe", None, 15, 70, {"A": 40, "B": 30, "C": 30},
          [], "INSUFFICIENT_DATA", 0)
    check("nonfinite_metrics", float("nan"), float("inf"), None, {},
          [], "INSUFFICIENT_DATA", 0)
    unknown = check("unknown_sector", .5, 15, 70, {"A": 40, "Unknown": 60},
                    [], "INSUFFICIENT_DATA", 0)
    assert unknown["observations"][0]["triggered"] is None
    check("known_risk_despite_missing", -.5, None, 70, {"A": 40, "B": 30, "C": 30},
          ["R2", "R7"], "REVIEW", 2)
    assert coverage == {r["id"] for r in RULES}
    print(f"  Expert: {len(rows)} cases passed; {len(coverage)}/{len(RULES)} rules covered")
    return pd.DataFrame(rows)


def evaluate_agent(train):
    rows, reference = [], None
    for profile, preferences in PROFILES.items():
        agent = UtilityPortfolioAgent(make_optimizer(train), TICKERS, SECTORS, profile=profile)
        result = agent.decide()
        assert result["preference_weights"] == preferences
        assert np.isclose(sum(preferences.values()), 1)
        candidates = result["alternative_actions"]
        assert result["actions_evaluated"] == 4
        assert {c["id"] for c in candidates} == set(ACTIONS)
        # Recreate scores independently from raw metrics and expected weights.
        calculated = {}
        for c in candidates:
            score = 0.0
            for metric, weight in preferences.items():
                values = [other["metrics"][metric] for other in candidates]
                low, high = min(values), max(values)
                if abs(high - low) <= 1e-10:
                    normalized = 50.0
                elif metric == "volatility":
                    normalized = (high - c["metrics"][metric]) / (high - low) * 100
                else:
                    normalized = (c["metrics"][metric] - low) / (high - low) * 100
                assert np.isclose(normalized, c["normalized_scores"][metric])
                assert np.isclose(normalized * weight, c["utility_contributions"][metric])
                score += normalized * weight
            assert np.isclose(score, c["utility_score"])
            assert -1e-8 <= score <= 100 + 1e-8
            calculated[c["id"]] = score
            weights = np.array([c["allocation"][t] / 100 for t in TICKERS])
            # Agent rounds to four decimal places in percentage units.
            if c["id"] != "maintain":
                assert np.all(weights <= agent.optimizer.max_weight + 1e-6)
            assert np.all(weights >= 0) and np.isclose(weights.sum(), 1, atol=3e-6)
            rows.append(dict(profile=profile, action=c["id"], rank=c["rank"],
                             utility=c["utility_score"], **c["metrics"],
                             expert_status=c["expert_assessment"]["status"],
                             **{f"weight_{t}": w for t, w in zip(TICKERS, weights)}))
        for i, c in enumerate(candidates, start=1):
            assert c["rank"] == i
        assert all(a["utility_score"] >= b["utility_score"]
                   for a, b in zip(candidates, candidates[1:]))
        selected = result["selected_action"]["id"]
        assert selected == candidates[0]["id"]
        assert np.isclose(calculated[selected], max(calculated.values()))
        assert np.isclose(result["current_utility"], calculated["maintain"])
        assert np.isclose(result["utility_improvement"], calculated[selected] - calculated["maintain"])
        assert result["utility_improvement"] >= -1e-8
        # Same data and fresh same seed: candidate set must not change with preferences.
        snapshot = {c["id"]: (c["allocation"], c["metrics"]) for c in candidates}
        if reference is None:
            reference = snapshot
        else:
            assert reference == snapshot, "Profile changed candidate allocation or metrics"
        print(f"  {profile}: {selected} ({calculated[selected]:.2f}/100)")
    # Explicit neutral and inverse normalization cases.
    assert agent.normalize_metric(2, 2, 2) == 50
    assert agent.normalize_metric(1, 1, 3, False) == 100
    assert agent.normalize_metric(3, 1, 3, False) == 0
    return pd.DataFrame(rows)


def save_plots(ga, convergence, agent, out):
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
    except ImportError:
        print("  matplotlib unavailable; CSV results still saved.")
        return
    fig, ax = plt.subplots(figsize=(8, 4.5))
    for seed, data in convergence.groupby("seed"):
        ax.plot(data.generation, data.fitness, label=f"Seed {seed}")
    ax.set(xlabel="Generation", ylabel="Best historical Sharpe", title="GA convergence (training data)")
    ax.legend()
    fig.tight_layout()
    fig.savefig(out / "ga_convergence.png", dpi=160)
    plt.close(fig)
    summary = ga.groupby("method")[["train_sharpe", "test_sharpe"]].mean()
    ax = summary.plot.bar(rot=15, figsize=(8, 4.5), color=["#2563eb", "#0d9488"])
    ax.set(ylabel="Sharpe ratio", title="Mean Sharpe across five seeds")
    ax.axhline(0, color="gray", linewidth=.8)
    ax.figure.tight_layout()
    ax.figure.savefig(out / "ga_comparison.png", dpi=160)
    plt.close(ax.figure)
    pivot = agent.pivot(index="action", columns="profile", values="utility")
    ax = pivot.plot.bar(rot=15, figsize=(9, 4.5))
    ax.set(ylabel="Relative utility (0–100)", title="Decision agent preference sensitivity", ylim=(0, 100))
    ax.figure.tight_layout()
    ax.figure.savefig(out / "agent_preferences.png", dpi=160)
    plt.close(ax.figure)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group()
    source.add_argument("--historical", action="store_true")
    source.add_argument("--returns-csv", type=Path)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    data, mode = load_returns(args)
    cut = int(len(data) * .7)
    train, test = data.iloc[:cut], data.iloc[cut:]
    out = args.output or Path(__file__).resolve().parent / "results" / mode
    out.mkdir(parents=True, exist_ok=True)
    data.to_csv(out / "returns.csv", index_label="date")
    print(f"Source: {mode}; {len(train)} train / {len(test)} holdout observations")
    print("1. Genetic algorithm and baselines")
    ga, trace, sensitivity = evaluate_ga(train.to_numpy(), test.to_numpy())
    print("2. Expert system validation")
    expert = evaluate_expert()
    print("3. Decision agent validation")
    agent = evaluate_agent(train.to_numpy())
    for name, frame in [
        ("ga_comparison", ga), ("ga_convergence", trace), ("ga_mutation_sensitivity", sensitivity),
        ("expert_tests", expert), ("agent_preferences", agent),
    ]:
        frame.to_csv(out / f"{name}.csv", index=False)
    summary = ga.groupby("method")[[
        "train_sharpe", "test_sharpe", "train_volatility", "test_volatility",
        "train_annual_return", "test_annual_return", "runtime_seconds"
    ]].agg(["mean", "std"])
    summary.to_csv(out / "ga_summary.csv")
    metadata = dict(mode=mode, tickers=TICKERS, current_weights=CURRENT.tolist(),
                    train_start=str(train.index[0].date()), train_end=str(train.index[-1].date()),
                    test_start=str(test.index[0].date()), test_end=str(test.index[-1].date()),
                    train_observations=len(train), test_observations=len(test),
                    seeds=SEEDS, population_size=POPULATION, generations=GENERATIONS,
                    annual_risk_free_rate=RF, base_mutation_rate=MUTATION,
                    expert_cases=len(expert), all_expert_cases_passed=True,
                    candidate_cap=.40, fitness_evaluations=POPULATION * (GENERATIONS + 1),
                    limitations=[
                        "Sample portfolio weights, not actual account holdings.",
                        "Synthetic runs are software validation, not market evidence.",
                        "Holdout measures fixed-weight daily return series, not buy-and-hold.",
                        "Costs, taxation and trading slippage not modeled.",
                        "One fixed asset universe and historical split; no future performance claims.",
                        "Expert tests verify specified rules, not predictive financial accuracy.",
                        "Utility is candidate-relative and profiles are illustrative."
                    ])
    (out / "metadata.json").write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    save_plots(ga, trace, agent, out)
    print("\nMean Sharpe by method:")
    print(ga.groupby("method")[["train_sharpe", "test_sharpe"]].mean().round(4))
    print("\nAll validation assertions passed.")
    print(f"Results saved to {out.resolve()}")


if __name__ == "__main__":
    main()
