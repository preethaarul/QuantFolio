# Quantfolio

**Explainable AI-driven portfolio risk analysis and optimisation**

Quantfolio is a full-stack educational decision-support platform for analysing equity portfolios, evaluating historical risk and comparing simulated allocations. It combines three independently implemented classical AI modules with a market forecasting model and a conversational assistant.

**Live application:** [Quantfolio](https://quantfolio-qf.vercel.app) · **API:** [Swagger documentation](https://quantfolio-rc64.onrender.com/docs)

> Educational simulation only. Results are based on historical observations and illustrative preferences. No trades are executed, and no future returns are guaranteed.

## Problem and approach

Portfolio trackers often provide a collection of metrics without explaining which risk conditions are present or how different allocation scenarios compare. Quantfolio connects three distinct tasks: searching feasible allocations, reasoning over risk conditions and evaluating alternative actions against user-selected preferences. The interface exposes the search convergence, inference trace and utility breakdown rather than presenting an unexplained recommendation.

## Core AI modules

| Module | Implementation | Explainable output |
| --- | --- | --- |
| Constrained genetic algorithm | Real-valued allocation chromosomes, tournament selection, arithmetic crossover, Gaussian mutation, constraint repair and elitism; maximises historical annualised Sharpe ratio | Current vs simulated allocation, historical risk/return metrics, best-fitness convergence |
| Forward-chaining expert system | Eight production rules over observed portfolio facts; derived facts can trigger subsequent rules | Observed facts, rule firings, inference rounds and conclusion |
| Utility-based decision agent | Compares maintaining the current allocation, equal weights, Sharpe-focused GA and volatility-focused GA; ranks alternatives by a weighted, candidate-relative utility | Scenario ranking, metric trade-offs, utility contributions and expert assessment |

The GA constrains simulated weights to be non-negative, sum to one, and remain below an asset allocation cap (60% for two assets; 40% for three or more). The actual current allocation remains a separate baseline, even when it exceeds the cap.

### Decision profiles

| Criterion | Conservative | Balanced | Aggressive |
| --- | ---: | ---: | ---: |
| Historical Sharpe ratio | 20% | 35% | 25% |
| Volatility (lower is preferred) | 45% | 30% | 15% |
| Allocation diversification | 30% | 20% | 10% |
| Historical annualised mean return | 5% | 15% | 50% |

These weights are illustrative preferences, not validated investor suitability assessments. The utility score is a relative comparison of the four candidates, not a probability or expected return. Expert findings explain risks independently of the utility ranking.

## System architecture

```mermaid
flowchart TD
    User["User"] --> UI["React + TypeScript dashboard"]
    UI --> API["FastAPI REST API"]
    API --> Auth["JWT authentication and portfolio ownership"]
    API --> DB[("PostgreSQL")]
    API --> Data["Market and news data"]
    Data --> Yahoo["Yahoo Finance via yfinance"]
    Data --> News["NewsAPI"]
    API --> Metrics["Historical portfolio metrics"]
    Data --> Metrics
    Metrics --> GA["Genetic algorithm"]
    Metrics --> Expert["Forward-chaining expert system"]
    GA --> Agent["Utility-based decision agent"]
    Metrics --> Agent
    Agent --> Expert
    API --> Chronos["Pretrained Amazon Chronos model"]
    API --> Gemini["Gemini conversational assistant"]
    GA --> API
    Expert --> API
    Agent --> API
```

Supporting capabilities include JWT-protected holdings management, portfolio value and benchmark views, manual what-if analysis, PDF/CSV export, keyword-based news sentiment, pretrained 30-day Chronos forecasting and Gemini-powered portfolio Q&A. The chatbot context uses recorded invested capital and purchase prices, not an invented live valuation.

## Experimental evaluation

The standalone evaluation module uses synthetic returns (software validation) and a separately collected historical dataset. The historical experiment uses five NSE stocks (INFY, HDFCBANK, ICICIBANK, ITC, RELIANCE), a chronological 345-observation training set (2024-01-02 to 2025-05-28), a 149-observation holdout (2025-05-29 to 2025-12-31), and five seeds (42–46). Candidate allocations are selected on training data and then evaluated on the held-out returns. The random-search baseline uses the same fitness-evaluation budget as the GA.

### Historical experiment: mean Sharpe ratio across five seeds

| Method | Training | Holdout |
| --- | ---: | ---: |
| Current sample allocation | 0.6238 | -0.2519 |
| Equal weight | 0.4160 | -0.1827 |
| Genetic algorithm | **0.7647** | -0.4050 |
| Random search | 0.7637 | -0.4150 |

The GA achieved the highest observed training Sharpe, marginally above random search. However, both optimised methods underperformed the current and equal-weight baselines on the holdout. This demonstrates the limitations of optimising historical samples; the experiment does not establish future outperformance.

### Software validation

- GA: allocation constraints, reproducibility, monotonic best-fitness trace, baseline comparison and mutation-rate sensitivity.
- Expert system: 21 test cases, all passed; all 8 rules exercised. This is rule coverage, not financial prediction accuracy.
- Decision agent: all three preference profiles checked; candidate metrics, utility calculations and ranking independently verified.
- Seven automated regression tests passed, including invalid holding input and single-stock rejection.
- Synthetic evaluation outputs and plots are included under `backend/evaluation/results/synthetic/`.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS, Recharts |
| Backend | Python 3.11, FastAPI, SQLAlchemy, NumPy, pandas |
| Database and security | PostgreSQL, JWT, password hashing, ownership validation |
| Integrations | yfinance, NewsAPI, Amazon Chronos, Google Gemini |
| Deployment | Vercel (frontend), Render (backend), CPU-only PyTorch |

## Getting started

Prerequisites: Python 3.11, Node.js compatible with the project's Vite version, npm, a PostgreSQL database and credentials for the relevant external APIs.

Clone the repository:

```bash
git clone https://github.com/preethaarul/QuantFolio.git
cd QuantFolio
```

### Backend (Windows PowerShell)

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
python -m pip install torch==2.13.0 --index-url https://download.pytorch.org/whl/cpu
python -m pip install -r requirements.txt
```

Create a private `backend/.env` file. Use your own PostgreSQL connection string, a strong random JWT secret and API keys; the values below are placeholders only.

```dotenv
DATABASE_URL=postgresql://YOUR_USER:YOUR_PASSWORD@YOUR_HOST:5432/YOUR_DATABASE
SECRET_KEY=REPLACE_WITH_A_STRONG_RANDOM_SECRET
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=30
NEWS_API_KEY=YOUR_NEWS_API_KEY
GEMINI_API_KEY=YOUR_GEMINI_API_KEY
```

```powershell
uvicorn app.main:app --reload
```

The development API is available at `http://127.0.0.1:8000/docs`. The database configuration expects PostgreSQL with SSL.

### Frontend (separate terminal from the repository root)

```powershell
cd frontend
npm ci
```

Create `frontend/.env`:

```dotenv
VITE_API_URL=http://127.0.0.1:8000
```

```powershell
npm run dev
```

Never commit actual credentials or API keys. Register a test account and add at least two distinct stocks to try optimisation.

## Reproduce the AI experiments

From `backend`, with the virtual environment activated:

```bash
python -m unittest discover -s tests -v
python -m evaluation.evaluate_ai
python -m evaluation.evaluate_ai --historical
```

The historical command needs market-data connectivity. To replay a previously saved, authorised return dataset, use `python -m evaluation.evaluate_ai --returns-csv path/to/returns.csv`. Install `matplotlib` locally if plots are needed and it is not already installed. No database writes or trading are performed by the evaluation scripts.

## Limitations

- Training Sharpe optimisation can overfit; one universe and one chronological split are not sufficient to establish generalisation.
- Historical experiments model fixed-weight daily returns and omit transaction costs, taxation and slippage.
- Risk thresholds and preference weights are illustrative. Rule coverage is not a measure of financial risk prediction accuracy.
- Market data and external AI services can be unavailable or rate-limited.
- Chronos and Gemini are pretrained external models; the project does not claim to train them from scratch or establish their predictive accuracy.
- News sentiment uses a simple keyword heuristic and does not resolve context, negation or sarcasm reliably.

## Academic context

Developed as an individual B.Tech Computer Science and Engineering project at VIT Chennai. The primary AI course contributions are intelligent agents, genetic local search and symbolic forward chaining. Other AI integrations complement the classical AI modules.

**Author:** Preetha Arul
