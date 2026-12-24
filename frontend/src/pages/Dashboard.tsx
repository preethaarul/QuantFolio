import { useState, useEffect, useRef, useMemo } from 'react';
import {
  FileDown,
  FileText,
  TrendingUp,
  TrendingDown,
  Minus,
  X,
  ArrowLeftRight,
  MoreHorizontal,
  Trash2
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Tooltip, ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid } from 'recharts';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { AIChatDrawer } from '../components/AI_ChatDrawer';
import { PortfolioChart } from '../components/PortfolioChart';
import AIInsightsPage from './AIInsightsPage';
import RiskHealthDiagnosticsPage from './RiskHealthDiagnosticsPage';
import {
  getPortfolios, createPortfolio, getHoldings, addHolding,
  deleteHolding, getMultiplePrices,
  whatIfSimulation, searchStocks, getPortfolioHistory, getBenchmarkComparison,
  getStockPrice,
  getStockForecast,
  optimizePortfolio,
  evaluatePortfolioDecision
} from '../services/api';

import type {
  PortfolioOptimizationResult,
  PortfolioDecisionResult,
  DecisionProfile,
  DecisionCriterion
} from '../services/api';

interface Holding {
  id: number;
  ticker: string;
  company_name: string;
  quantity: number;
  buy_price: number;
  added_at: string;
}

interface Portfolio {
  id: number;
  name: string;
  created_at: string;
  holdings: Holding[];
}

const COLORS = ['#3b82f6', '#22c55e', '#f59e0b', '#a78bfa', '#f87171', '#34d399'];
const POPULAR_STOCKS = [
  { ticker: 'RELIANCE', name: 'Reliance Industries Ltd' },
  { ticker: 'TCS', name: 'Tata Consultancy Services Ltd' },
  { ticker: 'HDFCBANK', name: 'HDFC Bank Ltd' },
  { ticker: 'INFY', name: 'Infosys Ltd' },
  { ticker: 'ICICIBANK', name: 'ICICI Bank Ltd' },
  { ticker: 'ITC', name: 'ITC Ltd' }
];

function Skeleton({ className }: { className?: string }) {
  return <div className={`animate-pulse bg-[#1e293b] rounded-lg ${className}`} />;
}
function ForecastModal({ ticker, onClose }: { ticker: string; onClose: () => void }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const chartData = useMemo(() => {
    if (!data?.forecast?.length || data?.current_price == null) return [];

    const normalized = data.forecast.map((item: any) => ({
      date: item.date,
      price: Number(item.predicted_price),
      upper: Number(item.upper_bound ?? item.predicted_price),
      lower: Number(item.lower_bound ?? item.predicted_price),
    }));

    const currentPrice = Number(data.current_price);
    const firstForecastPrice = normalized[0]?.price ?? currentPrice;

    if (Math.abs(currentPrice - firstForecastPrice) > 0.01) {
      return [{ date: 'Today', price: currentPrice, upper: currentPrice, lower: currentPrice }, ...normalized];
    }
    return normalized;
  }, [data]);

  const computedChangePct = data?.expected_return_pct ?? null;

  useEffect(() => {
    let isMounted = true;
    const fetchForecast = async () => {
      try {
        const res = await getStockForecast(ticker);
        if (isMounted) setData(res.data);
      } catch {
        toast.error(`Could not load forecast for ${ticker}`);
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    fetchForecast();
    return () => { isMounted = false; };
  }, [ticker]);

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
<div className="bg-slate-900 border border-slate-700/60 rounded-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto shadow-2xl p-5 sm:p-6 relative">        <button onClick={onClose} className="absolute top-4 right-4 text-slate-400 hover:text-white text-lg transition">
          <X className="w-5 h-5" />
        </button>
        <div className="mb-4">
          <h3 className="text-xl font-bold text-white mt-1">{ticker} — 30-Day Forecast</h3>
        </div>
        {loading ? (
          <div className="py-16 text-center text-slate-400">
            <div className="animate-spin h-6 w-6 border-2 border-cyan-400 border-t-transparent rounded-full mx-auto mb-3" />
            Generating 30-day forecast...
          </div>
        ) : data ? (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3 bg-slate-800/50 p-4 rounded-xl border border-slate-700/40">
              <div>
                <div className="text-xs text-slate-400">Reference Price</div>
                <div className="text-lg font-bold text-slate-100">₹{data.current_price?.toLocaleString('en-IN')}</div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Projected 30-Day Return</div>
                <div className={`text-lg font-bold ${
                  computedChangePct == null
                    ? 'text-slate-400'
                    : Number(computedChangePct) >= 0
                      ? 'text-emerald-400'
                      : 'text-rose-400'
                }`}>

                  {computedChangePct == null
                    ? 'N/A'
                    : `${Number(computedChangePct) >= 0 ? '+' : ''}${computedChangePct}%`}

                </div>  
              </div>
            </div>
            <div className="h-60 w-full pt-2">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={240} aspect={undefined}>
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#94a3b8' }} interval={4}/>
                  <YAxis
                    tick={{ fontSize: 10, fill: '#94a3b8' }}
                    domain={[(dataMin: number) => dataMin * 0.98, (dataMax: number) => dataMax * 1.02]}
                  />
                  <Tooltip 
                    formatter={(value: any, name: any) => [
                      `₹${value}`, 
name === 'upper'
  ? 'Upper Estimate'
  : name === 'lower'
    ? 'Lower Estimate'
    : 'Predicted Price'                    ]} 
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '8px', fontSize: '12px' }} 
                    itemSorter={(item: any) => {
              if (item.dataKey === 'upper') return -1;
              if (item.dataKey === 'price') return 0;
              return 1;
            }}
                  />
                  <Line type="monotone" dataKey="upper" stroke="#4ade80" strokeDasharray="3 3" strokeWidth={1} dot={false} name="upper" />
                  <Line type="monotone" dataKey="lower" stroke="#f87171" strokeDasharray="3 3" strokeWidth={1} dot={false} name="lower" />
                  <Line type="monotone" dataKey="price" stroke="#38bdf8" strokeWidth={2.5} dot={false} name="price" />
                </LineChart>
              </ResponsiveContainer>
            </div>
           {/* Forecast chart legend */}
<div className="flex flex-wrap items-center justify-center gap-4 text-xs text-slate-400">

  <div className="flex items-center gap-1.5">

    <div className="w-4 border-t-2 border-cyan-400" />

    Predicted Price

  </div>

  <div className="flex items-center gap-1.5">

    <div className="w-4 border-t border-dashed border-emerald-400" />

    Upper Estimate

  </div>

  <div className="flex items-center gap-1.5">

    <div className="w-4 border-t border-dashed border-rose-400" />

    Lower Estimate

  </div>

</div>
            <p className="text-xs text-slate-400 leading-relaxed border-t border-slate-700/40 pt-3">

  Model-generated estimates based on market data.
  Actual prices may fall outside the estimated range.
  Future returns are not guaranteed.

</p>
          </div>
        ) : (
          <div className="py-12 text-center text-slate-400 text-sm">Unable to load forecast. Please try again.</div>
        )}
      </div>
    </div>
  );
}


function PortfolioOptimizer({
  portfolio
}: {
  portfolio: Portfolio | null
}) {
  const [optimization, setOptimization] =
    useState<PortfolioOptimizationResult | null>(null);

  const [optimizing, setOptimizing] = useState(false);

  const distinctStocks = new Set(
    (portfolio?.holdings || [])
      .filter(h => h.quantity > 0)
      .map(h =>
        h.ticker.trim().toUpperCase().replace(/\.NS$/, '')
      )
  ).size;

  const runOptimization = async () => {
    if (!portfolio || distinctStocks < 2) return;

    setOptimizing(true);
    setOptimization(null);

    try {
      const res = await optimizePortfolio(portfolio.id);

      setOptimization(res.data);

      toast.success('AI portfolio optimisation completed!');
    } catch (error) {
      console.error('Optimisation failed:', error);

      toast.error(
        'Portfolio optimisation failed. Please try again.'
      );
    } finally {
      setOptimizing(false);
    }
  };

  const formatNumber = (
    value: number | null,
    digits: number = 2
  ) => {
    return value === null
      ? 'N/A'
      : value.toFixed(digits);
  };

  return (
    <div className="col-span-2 bg-slate-900/50 backdrop-blur-md rounded-2xl border border-slate-600/30 p-6">

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-5">

        <div>
          <h3 className="text-lg font-semibold text-white">
            AI Portfolio Optimiser
          </h3>

          <p className="text-sm text-slate-400 mt-1">
            Genetic Algorithm-based constrained portfolio
            optimisation
          </p>
        </div>

        <button
          onClick={runOptimization}
          disabled={optimizing || distinctStocks < 2}
          className="flex items-center justify-center gap-2 bg-[#185FA5] hover:bg-[#2579cc] text-white rounded-xl px-5 py-2.5 text-sm font-medium transition disabled:opacity-50"
        >
          <TrendingUp className="h-4 w-4" />

          {optimizing ? 'Optimising...' : 'AI Optimise'}
        </button>

      </div>

      {/* Minimum holdings requirement */}
      {distinctStocks < 2 && (
        <div className="text-sm text-amber-400">
          Add at least two distinct stocks to use optimisation.
        </div>
      )}

      {/* Loading state */}
      {optimizing && (
        <div className="py-10 text-center">
          <div className="animate-spin h-8 w-8 rounded-full border-2 border-slate-600 border-t-blue-400 mx-auto mb-4" />

          <p className="text-sm text-slate-300">
            Evaluating candidate portfolio allocations...
          </p>
        </div>
      )}

      {/* Initial state */}
      {!optimization && !optimizing && distinctStocks >= 2 && (
        <div className="text-sm text-slate-400 bg-slate-800/40 rounded-xl p-5">
          Click AI Optimise to simulate alternative allocations
          using evolutionary search and historical market data.
          Your actual holdings will not be modified.
        </div>
      )}

      {/* Optimisation results */}
      {optimization && (

        <div className="flex flex-col gap-5">

        
          {/* Metric comparison */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

            <div className="bg-slate-800/50 rounded-xl border border-slate-700/30 p-4">

              <div className="text-sm text-slate-400 mb-3">
                Historical Sharpe Ratio
              </div>

              <div className="flex items-center gap-4">

                <div>
                  <div className="text-xs text-slate-500">
                    Current
                  </div>

                  <div className="text-xl font-semibold text-white">
                    {formatNumber(
                      optimization.current_sharpe, 4
                    )}
                  </div>
                </div>

                <span className="text-slate-500">→</span>

                <div>
                  <div className="text-xs text-slate-500">
                    Optimised
                  </div>

                  <div className="text-xl font-semibold text-cyan-400">
                    {formatNumber(
                      optimization.new_sharpe, 4
                    )}
                  </div>
                </div>

              </div>

              <div className={`text-xs mt-3 ${
                (optimization.sharpe_change ?? 0) > 0
                  ? 'text-emerald-400'
                  : (optimization.sharpe_change ?? 0) < 0
                    ? 'text-rose-400'
                    : 'text-slate-400'
              }`}>
                Change: {formatNumber(
                  optimization.sharpe_change, 4
                )}
              </div>

            </div>

            <div className="bg-slate-800/50 rounded-xl border border-slate-700/30 p-4">

              <div className="text-sm text-slate-400 mb-3">
                Annualised Volatility
              </div>

              <div className="flex items-center gap-4">

                <div>
                  <div className="text-xs text-slate-500">
                    Current
                  </div>

                  <div className="text-xl font-semibold text-white">
                    {optimization.current_volatility.toFixed(2)}%
                  </div>
                </div>

                <span className="text-slate-500">→</span>

                <div>
                  <div className="text-xs text-slate-500">
                    Optimised
                  </div>

                  <div className="text-xl font-semibold text-cyan-400">
                    {optimization.new_volatility.toFixed(2)}%
                  </div>
                </div>

              </div>

              <div className={`text-xs mt-3 ${
                optimization.volatility_change < 0
                  ? 'text-emerald-400'
                  : optimization.volatility_change > 0
                    ? 'text-rose-400'
                    : 'text-slate-400'
              }`}>
                Change: {optimization.volatility_change.toFixed(2)}
                {' percentage points'}
              </div>

            </div>

          </div>

          {/* Allocation comparison */}
          <div className="bg-slate-800/40 border border-slate-700/30 rounded-xl p-5">

            <h4 className="text-sm font-medium text-slate-200 mb-4">
              Current vs Optimised Allocation
            </h4>

            <div className="overflow-x-auto">

              <table className="w-full text-sm text-left">

                <thead>
                  <tr className="text-slate-400 border-b border-slate-700">
                    <th className="pb-3">Stock</th>
                    <th className="pb-3 text-right">
                      Current
                    </th>
                    <th className="pb-3 text-right">
                      Optimised
                    </th>
                    <th className="pb-3 text-right">
                      Change (pp)
                    </th>
                  </tr>
                </thead>

                <tbody>

                  {Object.entries(
                    optimization.current_allocation
                  ).map(([ticker, current]) => {

                    const next =
                      optimization.optimized_allocation[ticker] ?? 0;

                    const change = next - current;

                    return (

                      <tr
                        key={ticker}
                        className="border-b border-slate-700/30"
                      >
                        <td className="py-3 text-slate-200 font-medium">
                          {ticker}
                        </td>

                        <td className="py-3 text-right text-slate-300">
                          {current.toFixed(2)}%
                        </td>

                        <td className="py-3 text-right text-cyan-400">
                          {next.toFixed(2)}%
                        </td>

                        <td className="py-3 text-right text-slate-300">
                          {change > 0 ? '+' : ''}
                          {change.toFixed(2)}
                        </td>
                      </tr>

                    );

                  })}

                </tbody>

              </table>

            </div>

            <p className="text-xs text-slate-400 mt-4">
              Current allocation is calculated using the latest
              aligned historical closing prices.
            </p>

          </div>
          <details className="rounded-xl border border-slate-700/40 bg-slate-900/40 p-4">

  <summary className="cursor-pointer text-sm font-medium text-slate-300 hover:text-white">
    View algorithm details
  </summary>

  <div className="mt-4 space-y-4">
      {/* Algorithm parameters */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">

            {[
              {
                label: 'Population size',
                value: optimization.population_size
              },
              {
                label: 'Generations',
                value: optimization.generations
              },
              {
                label: 'Mutation rate',
                value: `${optimization.mutation_rate * 100}%`
              },
              {
                label: 'Historical observations',
                value: optimization.observations
              }
            ].map(item => (

              <div
                key={item.label}
                className="bg-slate-800/50 rounded-xl border border-slate-700/30 p-4"
              >
                <div className="text-xs text-slate-400">
                  {item.label}
                </div>

                <div className="text-xl font-semibold text-white mt-1">
                  {item.value}
                </div>
              </div>

            ))}

          </div>


          {/* Genetic Algorithm convergence chart */}
          <div className="bg-slate-800/40 border border-slate-700/30 rounded-xl p-5">

            <h4 className="text-sm font-medium text-slate-200">
              Genetic Algorithm Convergence
            </h4>

            <p className="text-xs text-slate-400 mt-1 mb-5">
              Best fitness value found across generations
            </p>

            <ResponsiveContainer width="100%" height={240}>

              <LineChart data={optimization.convergence}>

                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#334155"
                />

                <XAxis
                  dataKey="generation"
                  type="number"
                  domain={[0, optimization.generations]}
                  tickCount={6}
                  stroke="#94a3b8"
                  tick={{ fontSize: 11 }}
                  label={{
                    value: 'Generation',
                    position: 'insideBottom',
                    offset: -2,
                    fill: '#94a3b8',
                    fontSize: 11
                  }}
                />

                <YAxis
                  stroke="#94a3b8"
                  tick={{ fontSize: 11 }}
                  domain={['auto', 'auto']}
                  tickFormatter={(value) =>
                    Number(value).toFixed(2)
                  }
                />

                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: '8px',
                    color: '#e2e8f0'
                  }}
                />

                <Line
                  type="linear"
                  dataKey="fitness"
                  name="Best Sharpe fitness"
                  stroke="#38bdf8"
                  strokeWidth={2.5}
                  dot={false}
                  activeDot={{ r: 5 }}
                />

              </LineChart>

            </ResponsiveContainer>

          </div>
            </div>
</details>

          {/* Simulation disclaimer */}
          <div className="rounded-xl bg-blue-950/30 border border-blue-800/30 p-4 text-xs text-slate-300 leading-relaxed">

            <div className="font-semibold text-blue-300 mb-1">
              Simulation only
            </div>

            Based on historical data up to {optimization.data_as_of}.
            Optimises historical Sharpe ratio under allocation constraints.
            Volatility or sector concentration may increase.
            Future returns are not guaranteed. No trades are executed.

          </div>

        </div>

      )}

    </div>
  );
}
// ==========================================================
// UTILITY-BASED INTELLIGENT PORTFOLIO AGENT
// ==========================================================

function PortfolioDecisionAgent({
  portfolio
}: {
  portfolio: Portfolio | null
}) {

  const [profile, setProfile] =
    useState<DecisionProfile>('balanced');

  const [decision, setDecision] =
    useState<PortfolioDecisionResult | null>(null);

  const [evaluating, setEvaluating] = useState(false);

  const [error, setError] = useState<string | null>(null);

  const profiles: {
    id: DecisionProfile;
    label: string;
  }[] = [
    { id: 'conservative', label: 'Conservative' },
    { id: 'balanced', label: 'Balanced' },
    { id: 'aggressive', label: 'Aggressive' }
  ];

  const criteria: {
    key: DecisionCriterion;
    label: string;
  }[] = [
    {
      key: 'sharpe',
      label: 'Risk-adjusted return'
    },
    {
      key: 'volatility',
      label: 'Low volatility'
    },
    {
      key: 'diversification',
      label: 'Allocation diversification'
    },
    {
      key: 'annual_return',
      label: 'Historical return'
    }
  ];

  const distinctStocks = new Set(
    (portfolio?.holdings || [])
      .filter(h => h.quantity > 0)
      .map(h =>
        h.ticker.trim().toUpperCase().replace(/\.NS$/, '')
      )
  ).size;


  // Evaluate portfolio alternatives

  const runDecision = async () => {

    if (
      !portfolio ||
      distinctStocks < 2 ||
      evaluating
    ) return;

    setEvaluating(true);
    setDecision(null);
    setError(null);

    try {

      const res = await evaluatePortfolioDecision(
        portfolio.id,
        profile
      );

      setDecision(res.data);

      toast.success('Portfolio evaluation completed!');

    } catch (err) {

      const detail = (
        err as {
          response?: {
            data?: {
              detail?: unknown
            }
          }
        }
      )?.response?.data?.detail;

      const message =
        typeof detail === 'string'
          ? detail
          : 'Portfolio evaluation failed. Please try again.';

      setError(message);

      toast.error(message);

    } finally {

      setEvaluating(false);

    }
  };


  // Clear previous results when preference changes

  const changeProfile = (next: DecisionProfile) => {

    if (evaluating || next === profile) return;

    setProfile(next);

    setDecision(null);

    setError(null);

  };


  const selected = decision?.selected_action;

  const baseline = decision?.alternative_actions.find(
    action => action.id === 'maintain'
  );

  const expert = selected?.expert_assessment;

  const format = (
    value: number | undefined | null,
    digits = 2
  ) => {

    if (value == null || !Number.isFinite(value)) {

      return 'N/A';

    }

    return value.toFixed(digits);

  };


  const formatFact = (fact: string) =>
    fact.replace(/_/g, ' ');


  const riskStatus = {

    PRIORITY_REVIEW: 'Priority Review',

    REVIEW: 'Review Suggested',

    INSUFFICIENT_DATA: 'Insufficient Data',

    NO_RULES_TRIGGERED: 'No Rules Triggered'

  } as Record<string, string>;


  return (

    <div className="rounded-2xl border border-slate-700/60 bg-slate-900/50 p-5 sm:p-6 space-y-5">

      {/* Header */}

      <div className="flex flex-wrap items-center justify-between gap-4">

        <div>

          <h3 className="text-lg font-semibold text-white">

            AI Decision Agent

          </h3>

          <p className="text-xs text-slate-400 mt-1">

            Utility-based portfolio scenario evaluation

          </p>

        </div>

        <button
          type="button"
          onClick={runDecision}
          disabled={
            evaluating ||
            distinctStocks < 2 ||
            !portfolio
          }
          className="rounded-xl bg-[#185FA5] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#2579cc] transition disabled:opacity-50 disabled:cursor-not-allowed"
        >

          {evaluating
            ? 'Evaluating...'
            : 'Evaluate Scenarios'}

        </button>

      </div>


      {/* Preference selector */}

      <div>

        <div className="text-xs font-medium text-slate-400 mb-2">

          Evaluation preference

        </div>

        <div className="grid grid-cols-3 gap-2">

          {profiles.map(item => (

            <button
              key={item.id}
              type="button"
              disabled={evaluating}
              aria-pressed={profile === item.id}
              onClick={() => changeProfile(item.id)}
              className={`rounded-xl border px-2 sm:px-4 py-3 text-xs sm:text-sm font-medium transition disabled:cursor-not-allowed ${

                profile === item.id

                  ? 'border-blue-500/40 bg-blue-600/20 text-white'

                  : 'border-slate-700/40 text-slate-400 hover:bg-slate-800/50'

              }`}
            >

              {item.label}

            </button>

          ))}

        </div>

      </div>


      {/* Minimum holdings requirement */}

      {distinctStocks < 2 && (

        <div className="rounded-xl bg-amber-950/20 border border-amber-700/30 p-4 text-sm text-amber-300">

          Add at least two distinct stocks to evaluate
          portfolio alternatives.

        </div>

      )}


      {/* Error state */}

      {error && (

        <div
          role="alert"
          className="rounded-xl bg-rose-950/20 border border-rose-700/30 p-4 text-sm text-rose-300"
        >

          {error}

        </div>

      )}


      {/* Loading state */}

      {evaluating && (

        <div className="py-10 text-center">

          <div className="mx-auto mb-4 h-7 w-7 animate-spin rounded-full border-2 border-slate-700 border-t-cyan-400" />

          <p className="text-sm text-slate-300">

            Generating and evaluating portfolio scenarios...

          </p>

          <p className="text-xs text-slate-500 mt-2">

            Running evolutionary search and utility analysis.

          </p>

        </div>

      )}


      {/* Initial state */}

      {!decision &&
        !evaluating &&
        !error &&
        distinctStocks >= 2 && (

        <div className="rounded-xl bg-slate-800/40 p-5 text-sm text-slate-400">

          Select a preference and evaluate four simulated
          portfolio allocations.

          Your actual holdings will remain unchanged.

        </div>

      )}


      {/* Decision results */}

      {decision && selected && (

        <div className="space-y-5">


          {/* Selected scenario */}

          <div className="rounded-2xl border border-blue-700/30 bg-blue-950/25 p-5">

            <div className="text-xs font-medium text-blue-300 mb-3">

              Highest-scoring scenario

            </div>

            <div className="flex flex-wrap items-center justify-between gap-4">

              <div>

                <h4 className="text-lg font-semibold text-white">

                  {selected.name}

                </h4>

                <p className="text-sm text-emerald-400 mt-2">

                  {decision.utility_improvement > 0 ? '+' : ''}

                  {format(decision.utility_improvement)}

                  {' '}utility points vs current allocation

                </p>

              </div>

              <div>

                <span className="text-3xl font-bold text-cyan-400">

                  {format(selected.utility_score)}

                </span>

                <span className="text-sm text-slate-400">

                  {' '}/ 100

                </span>

              </div>

            </div>

            <p className="text-xs text-slate-400 mt-4 leading-relaxed">

              {decision.explanation}

            </p>

          </div>


          {/* Scenario ranking */}

          <div className="rounded-xl border border-slate-700/40 bg-slate-800/20 p-5">

            <h4 className="text-sm font-semibold text-slate-200 mb-4">

              Scenario Comparison

            </h4>

            <div className="space-y-4">

              {decision.alternative_actions.map(action => (

                <div key={action.id}>

                  <div className="flex flex-wrap justify-between items-center gap-2 mb-2">

                    <div className="flex items-center gap-2">

                      <span className="text-sm text-slate-300">

                        {action.name}

                      </span>

                      {action.id === selected.id && (

                        <span className="rounded-md bg-cyan-950/50 px-2 py-1 text-[10px] font-medium text-cyan-300">

                          Selected

                        </span>

                      )}

                    </div>

                    <span className="text-sm font-medium text-slate-200">

                      {format(action.utility_score)}

                    </span>

                  </div>

                  <div className="h-2 rounded-full bg-slate-700/50 overflow-hidden">

                    <div
                      className={`h-full rounded-full transition-all ${

                        action.id === selected.id

                          ? 'bg-cyan-400'

                          : 'bg-slate-500'

                      }`}
                      style={{

                        width: `${Math.max(
                          0,
                          Math.min(100, action.utility_score)
                        )}%`

                      }}
                    />

                  </div>

                </div>

              ))}

            </div>

          </div>


          {/* Historical trade-offs */}

          <div className="rounded-xl border border-slate-700/40 p-4 overflow-x-auto">

            <h4 className="text-sm font-semibold text-slate-200 mb-3">

              Historical Trade-offs

            </h4>

            <table className="w-full text-sm">

              <thead>

                <tr className="text-xs text-slate-400 border-b border-slate-700/50">

                  <th className="text-left pb-3">Metric</th>

                  <th className="text-right pb-3">Current</th>

                  <th className="text-right pb-3">Selected</th>

                </tr>

              </thead>

              <tbody>

                {[
                  {
                    key: 'sharpe' as const,
                    label: 'Sharpe Ratio',
                    unit: ''
                  },
                  {
                    key: 'volatility' as const,
                    label: 'Annualised Volatility',
                    unit: '%'
                  },
                  {
                    key: 'annual_return' as const,
                    label: 'Historical Annualised Return',
                    unit: '%'
                  }
                ].map(item => (

                  <tr
                    key={item.key}
                    className="border-b border-slate-700/30"
                  >

                    <td className="py-3 text-slate-400">

                      {item.label}

                    </td>

                    <td className="py-3 text-right text-slate-300">

                      {baseline
                        ? `${format(baseline.metrics[item.key])}${item.unit}`
                        : 'N/A'}

                    </td>

                    <td className="py-3 text-right font-medium text-slate-200">

                      {format(selected.metrics[item.key])}

                      {item.unit}

                    </td>

                  </tr>

                ))}

              </tbody>

            </table>

          </div>


          {/* Expert assessment summary */}

          {expert && (

            <div className="rounded-xl border border-slate-700/40 bg-slate-800/30 p-4">

              <div className="flex flex-wrap justify-between items-center gap-2 mb-3">

                <h4 className="text-sm font-semibold text-slate-200">

                  Expert Assessment

                </h4>

                <span className={`rounded-lg px-2.5 py-1 text-xs font-medium ${

                  expert.status === 'PRIORITY_REVIEW'

                    ? 'bg-rose-900/30 text-rose-300'

                    : expert.status === 'REVIEW'

                      ? 'bg-amber-900/30 text-amber-300'

                      : 'bg-slate-700/40 text-slate-300'

                }`}>

                  {riskStatus[expert.status] ?? expert.status}

                </span>

              </div>

              <p className="text-sm text-slate-400 leading-relaxed">

                {expert.conclusion}

              </p>

              {expert.observations
                .filter(observation => observation.triggered === true)
                .map(observation => (

                  <div
                    key={observation.metric}
                    className="mt-2 text-xs text-amber-300"
                  >

                    {observation.metric}: {observation.value}

                  </div>

                ))}

              <p className="text-xs text-slate-500 mt-3">

                Expert-system findings explain risks; they do
                not override the utility ranking.

              </p>

            </div>

          )}


          {/* Allocation details */}

          <details className="rounded-xl border border-slate-700/40 p-4">

            <summary className="cursor-pointer text-sm font-medium text-slate-300 hover:text-white">

              View simulated allocation

            </summary>

            <div className="mt-4 overflow-x-auto">

              <table className="w-full text-sm">

                <thead>

                  <tr className="text-xs text-slate-400 border-b border-slate-700/50">

                    <th className="text-left pb-3">Stock</th>

                    <th className="text-right pb-3">Current</th>

                    <th className="text-right pb-3">Selected</th>

                  </tr>

                </thead>

                <tbody>

                  {Object.entries(selected.allocation).map(([ticker, weight]) => (

                    <tr
                      key={ticker}
                      className="border-b border-slate-700/30"
                    >

                      <td className="py-3 text-slate-200">

                        {ticker}

                      </td>

                      <td className="py-3 text-right text-slate-400">

                        {baseline
                          ? `${format(baseline.allocation[ticker] ?? 0)}%`
                          : 'N/A'}

                      </td>

                      <td className="py-3 text-right text-cyan-400">

                        {format(weight)}%

                      </td>

                    </tr>

                  ))}

                </tbody>

              </table>

              <p className="mt-3 text-xs text-slate-400">

                Alternative allocation cap:
                {' '}{decision.max_candidate_weight_pct}% per stock.
                The actual current allocation is retained as the baseline.

              </p>

            </div>

          </details>


          {/* Utility calculation details */}

          <details className="rounded-xl border border-slate-700/40 p-4">

            <summary className="cursor-pointer text-sm font-medium text-slate-300 hover:text-white">

              View utility breakdown

            </summary>

            <div className="mt-4 space-y-4">

              <div className="overflow-x-auto">

                <table className="w-full text-sm">

                  <thead>

                    <tr className="text-xs text-slate-400 border-b border-slate-700">

                      <th className="text-left pb-3">Criterion</th>

                      <th className="text-right pb-3">Weight</th>

                      <th className="text-right pb-3">Score</th>

                      <th className="text-right pb-3">Contribution</th>

                    </tr>

                  </thead>

                  <tbody>

                    {criteria.map(item => (

                      <tr
                        key={item.key}
                        className="border-b border-slate-700/30"
                      >

                        <td className="py-3 text-slate-300">

                          {item.label}

                        </td>

                        <td className="py-3 text-right text-slate-400">

                          {format(
                            decision.preference_weights[item.key] * 100,
                            0
                          )}%

                        </td>

                        <td className="py-3 text-right text-slate-300">

                          {format(selected.normalized_scores[item.key])}

                        </td>

                        <td className="py-3 text-right text-cyan-400">

                          {format(selected.utility_contributions[item.key])}

                        </td>

                      </tr>

                    ))}

                    <tr>

                      <td className="pt-3 font-semibold text-white">

                        Total Utility

                      </td>

                      <td />

                      <td />

                      <td className="pt-3 text-right font-semibold text-cyan-400">

                        {format(selected.utility_score)}

                      </td>

                    </tr>

                  </tbody>

                </table>

              </div>

              <div className="space-y-1 text-xs text-slate-400">

                <p>
                  Normalisation: {decision.normalization}
                </p>

                <p>
                  Diversification: {decision.diversification_method}
                </p>

                <p>
                  Alternatives evaluated: {decision.actions_evaluated}
                </p>

                <p>
                  Historical observations: {decision.observations}
                </p>

                <p>
                  Assumed risk-free rate:
                  {' '}{format(decision.risk_free_rate * 100)}%
                </p>

              </div>

            </div>

          </details>


          {/* Forward-chaining explanation */}

          {expert && (

            <details className="rounded-xl border border-slate-700/40 p-4">

              <summary className="cursor-pointer text-sm font-medium text-slate-300 hover:text-white">

                View expert reasoning

              </summary>

              <div className="mt-4 space-y-3">

                <p className="text-xs text-slate-400">

                  {expert.rules_triggered} rules triggered
                  across {expert.inference_rounds} inference
                  rounds.

                </p>

                {expert.reasoning_trace.length > 0 ? (

                  expert.reasoning_trace.map((step, index) => (

                    <div
                      key={`${step.rule_id}-${index}`}
                      className="rounded-xl border border-slate-700/30 bg-slate-800/30 p-4"
                    >

                      <div className="text-xs font-medium text-blue-400 mb-2">

                        {step.rule_id} · Round {step.round}

                      </div>

                      <div className="text-xs text-slate-400">

                        Premises: {step.premises.map(formatFact).join(', ')}

                      </div>

                      <div className="text-sm font-medium text-cyan-300 mt-2">

                        Inferred: {formatFact(step.conclusion)}

                      </div>

                      <p className="text-xs text-slate-400 mt-2">

                        {step.explanation}

                      </p>

                    </div>

                  ))

                ) : (

                  <p className="text-sm text-slate-400">

                    No additional facts were inferred.

                  </p>

                )}

                {expert.limitations.length > 0 && (

                  <ul className="list-disc pl-4 space-y-1 text-xs text-slate-500">

                    {expert.limitations.map((limitation, index) => (

                      <li key={index}>

                        {limitation}

                      </li>

                    ))}

                  </ul>

                )}

              </div>

            </details>

          )}


          {/* Simulation limitations */}

          <div className="rounded-xl border border-blue-800/30 bg-blue-950/20 p-4 text-xs text-slate-400 leading-relaxed">

            <div className="font-medium text-blue-300 mb-1">

              Simulation only

            </div>

            Based on historical data up to {decision.data_as_of}.
            Utility scores are relative comparisons, not
            probabilities or forecasts of future returns.
            No trades are executed.

            <details className="mt-3">

              <summary className="cursor-pointer text-slate-300">

                View limitations

              </summary>

              <ul className="list-disc pl-4 mt-2 space-y-1">

                {decision.limitations.map((limitation, index) => (

                  <li key={index}>

                    {limitation}

                  </li>

                ))}

              </ul>

            </details>

          </div>

        </div>

      )}

    </div>

  );

}
function WhatIfTab({ portfolio }: { portfolio: Portfolio | null }) {
  const [mode, setMode] = useState<'ai' | 'manual' | 'decision'>('ai');
  const [adjustments, setAdjustments] = useState<Record<string, number>>({});
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const holdings = portfolio?.holdings || [];
  const total = holdings.reduce((sum, h) => sum + h.quantity * h.buy_price, 0);
  const currentAlloc = holdings.reduce((acc, h) => {
    acc[h.ticker] = total > 0 ? Math.round((h.quantity * h.buy_price) / total * 100) : 0;
    return acc;
  }, {} as Record<string, number>);

  const getNewAlloc = (ticker: string) =>
    Math.max(0, Math.min(100, (currentAlloc[ticker] || 0) + (adjustments[ticker] || 0)));

  const simulate = async () => {
    if (!portfolio) return;
    setLoading(true);
    try {
      const res = await whatIfSimulation(portfolio.id, adjustments);
      setResult(res.data);
      toast.success('Simulation complete!');
    } catch {
      toast.error('Simulation failed.');
    } finally {
      setLoading(false);
    }
  };

  if (!holdings.length) return (
    <div className="bg-slate-900/50 backdrop-blur-md rounded-2xl border border-slate-600/30 p-8 text-center">
      <div className="text-slate-400 text-sm">Add holdings to use the simulator</div>
    </div>
  );

  return (
      <div className="space-y-4">
        {/* Optimisation mode selector */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-2xl border border-slate-700/60 bg-slate-900/50 p-2">
          <button
            type="button"
            onClick={() => setMode('ai')}
            aria-pressed={mode === 'ai'}
            className={`flex-1 rounded-xl px-4 py-3 text-sm font-medium transition ${
              mode === 'ai'
                ? 'bg-blue-600/20 border border-blue-500/30 text-white'
                : 'text-slate-400 hover:bg-slate-800/40'
            }`}
          >
            AI Optimisation
          </button>

          <button
            type="button"
            onClick={() => setMode('manual')}
            aria-pressed={mode === 'manual'}
            className={`flex-1 rounded-xl px-4 py-3 text-sm font-medium transition ${
              mode === 'manual'
                ? 'bg-blue-600/20 border border-blue-500/30 text-white'
                : 'text-slate-400 hover:bg-slate-800/40'
            }`}
          >
            Manual Simulation
          </button>
          <button
  type="button"
  onClick={() => setMode('decision')}
  aria-pressed={mode === 'decision'}
  className={`flex-1 rounded-xl px-4 py-3 text-sm font-medium transition ${
    mode === 'decision'
      ? 'bg-blue-600/20 border border-blue-500/30 text-white'
      : 'text-slate-400 hover:bg-slate-800/40'
  }`}
>
  Decision Agent
</button>

        </div>

        {/* Manual simulation */}
        <div className={
          mode === 'manual'
            ? 'grid grid-cols-1 lg:grid-cols-2 gap-4'
            : 'hidden'
        }>
      <div className="bg-slate-900/50 backdrop-blur-md rounded-2xl border border-slate-600/30 p-5 hover:bg-slate-900/60 transition">
        <div className="text-sm font-medium text-slate-300 mb-1">Adjust allocation</div>
        <div className="text-xs text-slate-400 mb-5">Drag sliders to simulate rebalancing</div>
        <div className="flex flex-col gap-5">
          {holdings.map(h => (
            <div key={h.ticker}>
              <div className="flex justify-between items-center mb-2">
                <div>
                  <span className="text-sm font-medium text-slate-200">{h.ticker}</span>
                  <span className="text-xs text-slate-400 ml-2">{h.company_name}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-400 line-through">{currentAlloc[h.ticker]}%</span>
                  <span className={`text-sm font-medium ${getNewAlloc(h.ticker) !== currentAlloc[h.ticker] ? 'text-cyan-400' : 'text-slate-200'}`}>
                    {getNewAlloc(h.ticker)}%
                  </span>
                </div>
              </div>
              <input type="range" min="0" max="100" value={getNewAlloc(h.ticker)}
                onChange={e => {
                  setAdjustments(prev => ({ ...prev, [h.ticker]: parseInt(e.target.value) - (currentAlloc[h.ticker] || 0) }));
                  setResult(null);
                }}
                className="w-full accent-blue-700" />
            </div>
          ))}
        </div>
        <div className="flex gap-2 mt-6">
          <button onClick={simulate} disabled={loading || Object.keys(adjustments).length === 0}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#185FA5] py-2 text-sm font-medium text-white shadow-lg shadow-blue-500/20 transition hover:bg-[#2579cc] disabled:opacity-50">
            {loading ? 'Computing...' : <><ArrowLeftRight className="h-4 w-4" /> Simulate</>}
          </button>
          <button onClick={() => { setAdjustments({}); setResult(null); }}
            className="px-4 border border-slate-600/30 text-slate-400 py-2 rounded-xl text-sm hover:bg-slate-800/40 hover:text-slate-300 transition">
            Reset
          </button>
        </div>
      </div>

      <div className="bg-slate-900/50 backdrop-blur-md rounded-2xl border border-slate-600/30 p-5 hover:bg-slate-900/60 transition">
        <div className="text-sm font-medium text-slate-300 mb-4">Impact analysis</div>
        {!result ? (
          <div className="text-sm text-slate-400 text-center py-12">
            Adjust sliders and click Simulate to see risk impact
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {[
              { label: 'Sharpe Ratio', current: result.current_sharpe, next: result.new_sharpe, change: result.sharpe_change, good: result.sharpe_change > 0 },
              { label: 'Annual Volatility', current: `${result.current_volatility}%`, next: `${result.new_volatility}%`, change: result.volatility_change, good: result.volatility_change < 0 },
            ].map((m, i) => (
              <div key={i} className="bg-slate-800/50 rounded-xl p-4 border border-slate-700/30">
                <div className="text-xs text-slate-400 mb-2">{m.label}</div>
                <div className="flex items-center gap-3">
                  <div className="text-center">
                    <div className="text-xs text-slate-400 mb-1">Current</div>
                    <div className="text-lg font-medium text-slate-200">{m.current}</div>
                  </div>
                  <div className="text-slate-600 text-xl">→</div>
                  <div className="text-center">
                    <div className="text-xs text-slate-400 mb-1">Simulated</div>
                    <div className={`text-lg font-medium ${m.good ? 'text-emerald-400' : 'text-rose-400'}`}>{m.next}</div>
                  </div>
                  <div className={`ml-auto text-sm font-medium px-2 py-1 rounded-lg ${m.good ? 'bg-emerald-900/40 text-emerald-400 border border-emerald-600/30' : 'bg-rose-900/40 text-rose-400 border border-rose-600/30'}`}>
                    {m.change > 0 ? '+' : ''}{m.change}
                  </div>
                </div>
              </div>
            ))}
            <div className={`p-4 rounded-lg border text-sm ${result.sharpe_change > 0 ? 'bg-emerald-900/20 border-emerald-600/30 text-emerald-300' : 'bg-amber-900/20 border-amber-600/30 text-amber-300'}`}>
              {result.sharpe_change > 0
                ? `✅ This rebalancing improves risk-adjusted return by ${result.sharpe_change} Sharpe points.`
                : `⚠️ This rebalancing reduces risk-adjusted return by ${Math.abs(result.sharpe_change)} Sharpe points.`}
            </div>
          </div>
        )}
      </div>

      </div>

    {/* AI Genetic Algorithm Portfolio Optimiser */}
    <div className={
      mode === 'ai' ? 'grid grid-cols-2 gap-4' : 'hidden'
    }>
      <PortfolioOptimizer
        key={portfolio?.id}
        portfolio={portfolio}
      />
    </div>
    {/* Utility-Based Intelligent Decision Agent */}
    <div className={mode === 'decision' ? 'block' : 'hidden'}>

      <PortfolioDecisionAgent
        key={portfolio?.id}
        portfolio={portfolio}
      />

    </div>

    </div>
  );
}

function ExportButton({ portfolio, livePrices, totalPnL, totalPnLPct }: {
  portfolio: Portfolio | null, livePrices: Record<string, number>,
  totalPnL: number, totalPnLPct: number
}) {
  const exportPDF = () => {
    const doc = new jsPDF();
    const date = new Date().toLocaleDateString('en-IN');
    const totalInvested = portfolio?.holdings.reduce((s, h) => s + h.quantity * h.buy_price, 0) || 0;
    const totalCurrentValue = portfolio?.holdings.reduce((s, h) => s + h.quantity * (livePrices[h.ticker] || h.buy_price), 0) || 0;

    doc.setFontSize(20); doc.setTextColor(24, 95, 165);
    doc.text('Quantfolio', 14, 20);
    doc.setFontSize(11); doc.setTextColor(100);
    doc.text(`Portfolio Report — ${date}`, 14, 28);
    doc.text(`Portfolio: ${portfolio?.name || ''}`, 14, 35);
    doc.setFontSize(12); doc.setTextColor(0);
    doc.text('Summary', 14, 48);

    autoTable(doc, {
      startY: 52,
      head: [['Metric', 'Value']],
      body: [
        ['Total Invested', `Rs ${totalInvested.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`],
        ['Current Value', `Rs ${totalCurrentValue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`],
        ['Total P&L', `${totalPnL >= 0 ? '+' : ''}Rs ${Math.abs(totalPnL).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`],
        ['Return', `${totalPnLPct >= 0 ? '+' : ''}${totalPnLPct.toFixed(2)}%`],
        ['Holdings', `${portfolio?.holdings.length || 0}`],
      ],
      theme: 'grid', headStyles: { fillColor: [24, 95, 165] },
    });

    const finalY = (doc as any).lastAutoTable.finalY + 10;
    doc.text('Holdings', 14, finalY);
    autoTable(doc, {
      startY: finalY + 4,
      head: [['Ticker', 'Company', 'Qty', 'Buy Price', 'Current Price', 'P&L']],
      body: portfolio?.holdings.map(h => {
        const cp = livePrices[h.ticker] || h.buy_price;
        const pnl = (h.quantity * cp) - (h.quantity * h.buy_price);
        const pnlPct = (pnl / (h.quantity * h.buy_price)) * 100;
        return [h.ticker, h.company_name, h.quantity, `Rs ${h.buy_price}`, `Rs ${cp}`,
          `${pnl >= 0 ? '+' : ''}Rs ${Math.abs(pnl).toFixed(0)} (${pnlPct.toFixed(1)}%)`];
      }) || [],
      theme: 'striped', headStyles: { fillColor: [24, 95, 165] },
    });

    doc.setFontSize(9); doc.setTextColor(150);
    doc.text(`Generated by Quantfolio on ${date} | For informational purposes only`, 14, 285);
    doc.save(`quantfolio-report-${date}.pdf`);
    toast.success('PDF downloaded!');
  };

  const exportCSV = () => {
    const rows = [
      ['Quantfolio Portfolio Report'],
      [`Generated: ${new Date().toLocaleDateString('en-IN')}`],
      [''],
      ['Ticker', 'Company', 'Quantity', 'Buy Price', 'Current Price', 'Current Value', 'P&L', 'P&L %'],
      ...(portfolio?.holdings.map(h => {
        const cp = livePrices[h.ticker] || h.buy_price;
        const pnl = (h.quantity * cp) - (h.quantity * h.buy_price);
        const pnlPct = (pnl / (h.quantity * h.buy_price)) * 100;
        return [h.ticker, h.company_name, h.quantity, h.buy_price, cp,
          (h.quantity * cp).toFixed(2), pnl.toFixed(2), pnlPct.toFixed(2) + '%'];
      }) || [])
    ];
    const csv = rows.map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quantfolio-${new Date().toLocaleDateString('en-IN')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('CSV downloaded!');
  };

  return (
    <div className="flex gap-2">
      <button onClick={exportPDF}
        className="flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-all"
        style={{ background: '#1e293b', border: '1px solid #334155', color: '#94a3b8' }}>
        <FileText className="h-4 w-4" /> Export PDF
      </button>
      <button onClick={exportCSV}
        className="flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-all"
        style={{ background: '#1e293b', border: '1px solid #334155', color: '#94a3b8' }}>
        <FileDown className="h-4 w-4" /> Export CSV
      </button>
    </div>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { logoutUser } = useAuth();
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAddHolding, setShowAddHolding] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');
  const [livePrices, setLivePrices] = useState<Record<string, number>>({});
  const [pricesLoading, setPricesLoading] = useState(false);
  const [niftyHistory, setNiftyHistory] = useState<any[]>([]);
  const [portfolioHistory, setPortfolioHistory] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [form, setForm] = useState({ ticker: '', company_name: '', quantity: '', buy_price: '' });
  const [lastUpdate, setLastUpdate] = useState(Date.now());
  const [selectedForecastTicker, setSelectedForecastTicker] = useState<string | null>(null);
  const isSelectingRef = useRef(false);

  useEffect(() => { loadPortfolio(); }, []);

  useEffect(() => {
    if (searchQuery.length === 0) { setSearchResults([]); return; }
    if (isSelectingRef.current) { isSelectingRef.current = false; return; }

    const localMatches = POPULAR_STOCKS.filter(s =>
      s.ticker.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.name.toLowerCase().includes(searchQuery.toLowerCase())
    ).map(s => ({ ...s, exchange: 'NSE', type: 'stock' }));

    if (localMatches.length > 0) setSearchResults(localMatches);
    if (searchQuery.length < 2) return;

    const timer = setTimeout(async () => {
      try {
        const res = await searchStocks(searchQuery);
        const apiResults = res.data.filter((r: any) => !localMatches.some(lm => lm.ticker === r.ticker));
        setSearchResults([...localMatches, ...apiResults]);
      } catch {
        setSearchResults(localMatches);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchHistory = async (portfolioId: number) => {
    try {
      const res = await getPortfolioHistory(portfolioId);
      setPortfolioHistory(res.data.history || []);
    } catch {
      console.error('Could not fetch history');
    }
  };

  // ── FIX 1: use res.data.data not res.data.history ─────────────────────────
  useEffect(() => {
    let mounted = true;
    const fetchBenchmark = async () => {
      if (!portfolio?.id) return;
      try {
        const res = await getBenchmarkComparison(portfolio.id);
        // Backend returns { data: [...], portfolio_return, nifty_return, alpha }
        // Each item in data has shape: { date, portfolio, nifty }
        if (mounted) setNiftyHistory(res.data.data || []);
      } catch (e) {
        console.error('Could not fetch benchmark', e);
      }
    };
    if (portfolio?.id && portfolioHistory.length > 0 && niftyHistory.length === 0) {
      fetchBenchmark();
    }
    return () => { mounted = false; };
  }, [portfolio?.id, portfolioHistory.length, niftyHistory.length]);

  const fetchLivePrices = async (holdings: Holding[]) => {
    if (!holdings.length) return;
    setPricesLoading(true);
    try {
      const res = await getMultiplePrices(holdings.map(h => h.ticker));
      setLivePrices(res.data);
    } catch {
      console.error('Could not fetch live prices');
    } finally {
      setPricesLoading(false);
    }
  };

  const loadPortfolio = async () => {
    try {
      const res = await getPortfolios();
      if (res.data.length === 0) {
        const created = await createPortfolio('My Portfolio');
        setPortfolio({ ...created.data, holdings: [] });
      } else {
        const p = res.data[0];
        const holdingsRes = await getHoldings(p.id);
        setPortfolio({ ...p, holdings: holdingsRes.data });
        fetchLivePrices(holdingsRes.data);
        fetchHistory(p.id);
      }
    } catch {
      logoutUser();
      navigate('/login');
    } finally {
      setLoading(false);
    }
  };

  const selectStock = async (ticker: string, name: string) => {
    isSelectingRef.current = true;
    setForm(prev => ({ ...prev, ticker, company_name: name }));
    setSearchQuery(name);
    setSearchResults([]);
    try {
      const priceRes = await getStockPrice(ticker);
      setForm(prev => ({ ...prev, buy_price: priceRes.data.current_price.toString() }));
      toast.success('Price auto-filled');
    } catch {
      toast.error('Could not fetch price.');
    }
  };

  const handleAddHolding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portfolio) return;
    try {
      await addHolding(portfolio.id, {
        ticker: form.ticker.toUpperCase().trim(),
        company_name: form.company_name.trim(),
        quantity: parseFloat(form.quantity),
        buy_price: parseFloat(form.buy_price),
      });
      setForm({ ticker: '', company_name: '', quantity: '', buy_price: '' });
      setSearchQuery('');
      setSearchResults([]);
      setShowAddHolding(false);
      await loadPortfolio();
      setLastUpdate(Date.now());
      toast.success('Holding added!');
    } catch {
      toast.error('Failed to add holding.');
    }
  };

  const handleDelete = async (holdingId: number) => {
    if (!portfolio) return;
    if (!confirm('Remove this holding?')) return;
    try {
      await deleteHolding(portfolio.id, holdingId);
      await loadPortfolio();
      setLastUpdate(Date.now());
      toast.success('Holding removed.');
    } catch {
      toast.error('Failed to remove holding.');
    }
  };

  const totalInvested = portfolio?.holdings.reduce((s, h) => s + h.quantity * h.buy_price, 0) || 0;
  const totalCurrentValue = portfolio?.holdings.reduce((s, h) => s + h.quantity * (livePrices[h.ticker] || h.buy_price), 0) || 0;
  const totalPnL = totalCurrentValue - totalInvested;
  const totalPnLPct = totalInvested > 0 ? (totalPnL / totalInvested) * 100 : 0;

  const aggregatedMap: Record<string, { ticker: string; name: string; value: number }> = {};
  (portfolio?.holdings || []).forEach(h => {
    const cp = livePrices[h.ticker] || h.buy_price;
    const val = h.quantity * cp;
    if (!aggregatedMap[h.ticker]) aggregatedMap[h.ticker] = { ticker: h.ticker, name: h.company_name, value: 0 };
    aggregatedMap[h.ticker].value += val;
  });
  const aggregatedHoldings = Object.values(aggregatedMap);
  const aggregatedTotal = aggregatedHoldings.reduce((s, a) => s + a.value, 0) || 0;
  const aggregatedAllocation = aggregatedHoldings.map(a => ({
    ticker: a.ticker,
    name: a.name,
    value: a.value,
    percent: aggregatedTotal > 0 ? (a.value / aggregatedTotal) * 100 : 0
  })).sort((a, b) => b.percent - a.percent);

  // ── FIX 2: niftyMap reads item.nifty — matches backend shape { date, portfolio, nifty }
  const rawHistoryData = useMemo(() => {
    if (!portfolioHistory || portfolioHistory.length === 0) return [];

    const niftyMap = new Map(
      niftyHistory.map((item: any) => [item.date, item.nifty ?? null])
    );

    return portfolioHistory.map(item => ({
      date: item.date,
      portfolioValue: item.value,
      niftyValue: niftyMap.get(item.date) ?? null,
    }));
  }, [portfolioHistory, niftyHistory]);

  if (loading) return (
    <div className="min-h-screen flex" style={{ background: '#0f172a' }}>
      <div className="w-56 p-6" style={{ background: '#0d1117' }}>
        <Skeleton className="h-6 w-28 mb-8" />
        {[...Array(5)].map((_, i) => (
  <Skeleton key={i} className="h-9 mb-2" />
        ))}
      </div>
      <div className="flex-1 p-8">
        <Skeleton className="h-8 w-48 mb-8" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          {[...Array(3)].map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      </div>
    </div>
  ); 

  return (
    <div className="min-h-screen flex relative overflow-hidden" style={{ background: '#0f172a' }}>
      {/* Sidebar */}
      <div className="w-56 fixed h-full z-10 flex flex-col py-6 px-4" style={{ background: '#0d1117', borderRight: '1px solid #1e293b' }}>
        <div className="text-xl font-bold text-white mb-8 px-2 tracking-tight">Quantfolio</div>
        {[
          { id: 'overview', label: 'Overview' },
          { id: 'holdings', label: 'Portfolio' },
          { id: 'risk-health', label: 'Risk & Health' },
          { id: 'whatif', label: 'Optimisation' },
          { id: 'ai-insights', label: 'Market Insights' },
        ].map(tab => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm mb-1 text-left font-medium w-full transition-all ${
              activeTab === tab.id ? 'bg-[#185FA5] text-white' : 'text-[#64748b] hover:text-[#94a3b8] hover:bg-[#1e293b]'
            }`}>
            <span className="ml-2">{tab.label}</span>
          </button>
        ))}
        <div className="mt-auto">
          <button onClick={() => { logoutUser(); navigate('/'); }}
            className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm w-full text-left transition-all text-[#64748b] hover:text-[#94a3b8] hover:bg-[#1e293b]">
            Log out
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="ml-56 flex-1 p-8 min-h-screen" style={{ background: '#0f172a' }}>
        <div className="flex items-center justify-between mb-8">
          <div>
            <div className="text-xl font-semibold text-white">
              {activeTab === 'overview' && 'Overview'}
              {activeTab === 'holdings' && 'Portfolio Holdings'}
              {activeTab === 'risk-health' && 'Risk & Health'}
              {activeTab === 'ai-insights' && 'Market Insights'}
              {activeTab === 'whatif' && 'Portfolio Optimisation'}
            </div>
            <div className="text-sm text-[#94a3b8]">{portfolio?.name}</div>
          </div>
          <div className="flex flex-wrap items-center gap-2">

  {(activeTab === 'overview' || activeTab === 'holdings') && (

    <ExportButton
      portfolio={portfolio}
      livePrices={livePrices}
      totalPnL={totalPnL}
      totalPnLPct={totalPnLPct}
    />

  )}

  {(
    activeTab === 'holdings' ||
    (
      activeTab === 'overview' &&
      !portfolio?.holdings.length
    )
  ) && (

    <button
      onClick={() => setShowAddHolding(true)}
      className="bg-[#185FA5] text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-[#2563eb] transition-all"
    >
      + Add holding
    </button>

  )}

</div>
        </div>

        {/* Overview Tab */}
        {activeTab === 'overview' && (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-6 backdrop-blur-sm text-slate-100">
                <div className="text-xs text-slate-400 mb-2">Total Invested</div>
                <div className="text-2xl font-semibold">₹{totalInvested.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</div>
              </div>
              <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-6 backdrop-blur-sm text-slate-100">
                <div className="text-xs text-slate-400 mb-2">Current Value</div>
                <div className="text-2xl font-semibold">₹{totalCurrentValue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</div>
              </div>
              <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-6 backdrop-blur-sm">
              <div className="text-xs text-slate-400 mb-2">
                Total Profit / Loss
              </div>

              <div className={`text-2xl font-semibold ${
                totalPnL >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}>
                {totalPnL >= 0 ? '+' : '-'}₹
                {Math.abs(totalPnL).toLocaleString('en-IN', {
                  maximumFractionDigits: 0
                })}
              </div>

              <div className={`text-sm font-medium mt-2 ${
                totalPnLPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}>
                {totalPnLPct >= 0 ? '+' : ''}
                {totalPnLPct.toFixed(2)}% total return
              </div>
            </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <PortfolioChart rawHistoryData={rawHistoryData} />

              <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-6 backdrop-blur-sm text-slate-100">
                <div className="text-sm font-medium text-slate-200 mb-3">Allocation</div>
                {aggregatedAllocation.length > 0 ? (
                  <div className="space-y-4">
                    <div className="w-full h-6 bg-slate-800 rounded-full overflow-hidden flex">
                      {aggregatedAllocation.map((a, i) => (
                        <div key={a.ticker} title={`${a.ticker} ${a.percent.toFixed(1)}%`}
                          style={{ width: `${Math.max(1, Math.round(a.percent))}%`, background: COLORS[i % COLORS.length] }} />
                      ))}
                    </div>
                    <div className="flex gap-2 flex-wrap mt-2">
                      {aggregatedAllocation.map((a, i) => (
                        <div key={a.ticker} className="px-3 py-2 bg-slate-800/60 border border-slate-700 rounded-lg text-xs text-slate-200 flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                          <div className="font-medium">{a.ticker}</div>
                          <div className="text-slate-400">{a.percent.toFixed(1)}%</div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="text-sm text-slate-400 text-center py-8">Add holdings to see allocation</div>
                )}

                <details className="mt-6 border-t border-slate-800 pt-4">
                <summary className="cursor-pointer text-sm font-medium text-slate-300 hover:text-white">
                  View holdings snapshot
                </summary>

                <div className="mt-4">
                  {portfolio?.holdings.length ? (
                    <div className="w-full overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-left text-xs text-slate-400">
                            <th className="pb-2">Asset</th>
                            <th className="pb-2">Current Value</th>
                            <th className="pb-2">P&L</th>
                          </tr>
                        </thead>
                        <tbody>
                          {aggregatedAllocation.map((a) => {
                            const holding = portfolio.holdings.find(h => h.ticker === a.ticker);
                            const invested = holding ? holding.quantity * holding.buy_price : 0;
                            const pnlPct = invested > 0 ? ((a.value - invested) / invested) * 100 : 0;
                            return (
                              <tr key={a.ticker} className="border-t border-slate-800">
                                <td className="py-3">
                                  <div className="font-medium text-slate-100">{a.ticker}</div>
                                  <div className="text-xs text-slate-400">{a.name}</div>
                                </td>
                                <td className="py-3 font-semibold text-slate-100">₹{Math.round(a.value).toLocaleString('en-IN')}</td>
                                <td className="py-3">
                                  <div className="flex items-center gap-2">
                                    {pnlPct > 0 ? <TrendingUp className="w-4 h-4 text-emerald-400" /> : pnlPct < 0 ? <TrendingDown className="w-4 h-4 text-rose-400" /> : <Minus className="w-4 h-4 text-slate-400" />}
                                    <span className={`text-sm ${pnlPct > 0 ? 'text-emerald-400' : pnlPct < 0 ? 'text-rose-400' : 'text-slate-400'}`}>
                                      {pnlPct > 0 ? '+' : ''}{pnlPct.toFixed(1)}%
                                    </span>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                   <div className="text-sm text-slate-400 text-center py-8">No holdings yet</div>
                  )}
                  </div>
                  </details>
              </div>
            </div>
          </div>
        )}
{/* Holdings Tab */}
{activeTab === 'holdings' && (

  <div
    className="rounded-xl overflow-x-auto"
    style={{
      background: 'rgba(15,23,42,0.6)',
      border: '1px solid #1e293b'
    }}
  >

    <table className="w-full">

      <thead>

        <tr style={{ borderBottom: '1px solid #1e293b' }}>

          {[
            'Asset',
            'Qty',
            'Buy Price',
            'Current Price',
            'Current Value',
            'P&L',
            'Actions'
          ].map(h => (

            <th
              key={h}
              className="text-left text-xs font-semibold px-5 py-3.5 uppercase tracking-wider whitespace-nowrap"
              style={{ color: '#64748b' }}
            >
              {h}
            </th>

          ))}

        </tr>

      </thead>

      <tbody>

        {portfolio?.holdings.length ? (

          portfolio.holdings.map((h) => {

            const cp = livePrices[h.ticker] || h.buy_price;
            const cv = h.quantity * cp;
            const pnl = cv - (h.quantity * h.buy_price);

            const pnlPct =
              (pnl / (h.quantity * h.buy_price)) * 100;

            return (

              <tr
                key={h.id}
                className="transition-colors hover:bg-slate-800/30"
                style={{ borderBottom: '1px solid #1e293b' }}
              >

                {/* Combined ticker and company name */}
                <td className="px-5 py-4">

                  <div className="text-sm font-semibold text-blue-400">
                    {h.ticker}
                  </div>

                  <div className="text-xs text-slate-400 mt-1">
                    {h.company_name}
                  </div>

                </td>

                {/* Quantity */}
                <td className="px-5 py-4 text-sm font-medium text-white">
                  {h.quantity}
                </td>

                {/* Buy price */}
                <td className="px-5 py-4 text-sm text-white whitespace-nowrap">
                  ₹{h.buy_price.toLocaleString('en-IN')}
                </td>

                {/* Current price */}
                <td className="px-5 py-4 text-sm text-white whitespace-nowrap">

                  {pricesLoading
                    ? <Skeleton className="h-4 w-16" />
                    : `₹${cp.toLocaleString('en-IN')}`}

                </td>

                {/* Current value */}
                <td className="px-5 py-4 text-sm font-semibold text-white whitespace-nowrap">

                  ₹{cv.toLocaleString('en-IN', {
                    maximumFractionDigits: 0
                  })}

                </td>

                {/* Combined P&L amount and percentage */}
                <td className="px-5 py-4 whitespace-nowrap">

                  <div className={`text-sm font-semibold ${
                    pnl >= 0
                      ? 'text-emerald-400'
                      : 'text-rose-400'
                  }`}>

                    {pnl >= 0 ? '+' : '-'}₹
                    {Math.abs(pnl).toLocaleString('en-IN', {
                      maximumFractionDigits: 0
                    })}

                  </div>

                  <div className={`text-xs mt-1 ${
                    pnl >= 0
                      ? 'text-emerald-400'
                      : 'text-rose-400'
                  }`}>

                    {pnlPct >= 0 ? '+' : ''}
                    {pnlPct.toFixed(1)}%

                  </div>

                </td>

                {/* Expandable holding actions */}
                <td className="px-5 py-4 align-top">

                  <details className="text-sm">

                    <summary
                      aria-label={`Actions for ${h.ticker}`}
                      className="list-none [&::-webkit-details-marker]:hidden cursor-pointer inline-flex items-center justify-center rounded-lg border border-slate-700 px-2 py-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                    >
                      <MoreHorizontal className="h-5 w-5" />
                    </summary>

                    <div className="mt-2 min-w-[145px] rounded-xl border border-slate-700 bg-slate-800 p-1.5">

                      <button
                        type="button"
                        onClick={(e) => {

                          const details =
                            e.currentTarget.closest('details');

                          if (details) details.open = false;

                          setSelectedForecastTicker(h.ticker);

                        }}
                        className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-slate-200 hover:bg-slate-700"
                      >

                        <TrendingUp className="h-4 w-4 text-cyan-400" />

                        View forecast

                      </button>

                      <button
                        type="button"
                        onClick={(e) => {

                          const details =
                            e.currentTarget.closest('details');

                          if (details) details.open = false;

                          handleDelete(h.id);

                        }}
                        className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-rose-400 hover:bg-rose-900/20"
                      >

                        <Trash2 className="h-4 w-4" />

                        Remove holding

                      </button>

                    </div>

                  </details>

                </td>

              </tr>

            );

          })

        ) : (

          <tr>

            <td
              colSpan={7}
              className="text-center text-sm py-12 text-slate-500"
            >
              No holdings yet — click "+ Add holding" to get started
            </td>

          </tr>

        )}

      </tbody>

    </table>

  </div>

)}
        {activeTab === 'risk-health' && <RiskHealthDiagnosticsPage portfolioId={portfolio?.id || 0} />}
        {activeTab === 'ai-insights' && <AIInsightsPage holdings={portfolio?.holdings || []} lastUpdate={lastUpdate} />}
        {activeTab === 'whatif' && <WhatIfTab portfolio={portfolio} />}
      </div>

      {selectedForecastTicker && (
        <ForecastModal ticker={selectedForecastTicker} onClose={() => setSelectedForecastTicker(null)} />
      )}

      <AIChatDrawer portfolioId={portfolio?.id || 0} />

      {showAddHolding && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-slate-50/50">
              <h3 className="text-lg font-semibold text-gray-900">Add new holding</h3>
              <button onClick={() => { setShowAddHolding(false); setSearchQuery(''); setSearchResults([]); }}
                className="text-gray-400 hover:text-gray-600 transition">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6">
              <div className="relative mb-6">
                <label className="text-[11px] uppercase tracking-wider font-bold text-gray-400 mb-2 block">Search NSE Stocks</label>
                <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} autoFocus
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all placeholder:text-gray-400"
                  placeholder="Type ticker (e.g. RELIANCE) or company..." />
                {searchResults.length > 0 && (
                  <div className="absolute z-20 w-full bg-white border border-gray-100 rounded-xl mt-2 shadow-xl overflow-hidden py-1">
                    {searchResults.map((r, i) => (
                      <button key={i} type="button" onMouseDown={(e) => { e.preventDefault(); selectStock(r.ticker, r.name); }}
                        className="w-full text-left px-4 py-3 hover:bg-blue-50/50 flex items-center justify-between">
                        <div>
                          <div className="font-bold text-gray-900">{r.ticker}</div>
                          <div className="text-xs text-gray-500">{r.name}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <form onSubmit={handleAddHolding} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[11px] uppercase tracking-wider font-bold text-gray-400 mb-1.5 block">Quantity</label>
                    <input type="number" step="any" value={form.quantity} onChange={e => setForm({ ...form, quantity: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm" placeholder="0.00" required />
                  </div>
                  <div>
                    <label className="text-[11px] uppercase tracking-wider font-bold text-gray-400 mb-1.5 block">Buy Price (₹)</label>
                    <input type="number" step="any" value={form.buy_price} onChange={e => setForm({ ...form, buy_price: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium text-blue-700" placeholder="0.00" required />
                  </div>
                </div>
                <button type="submit" disabled={!form.ticker || !form.quantity || !form.buy_price}
                  className="w-full bg-[#185FA5] text-white py-3 rounded-xl text-sm font-bold shadow-lg hover:bg-[#2579cc] transition-all disabled:opacity-50">
                  Add to Portfolio
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
