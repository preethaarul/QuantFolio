import React, { useEffect, useRef, useState } from 'react';
import { ShieldAlert, Activity, TrendingUp, AlertTriangle, RefreshCcw, FileText, FileDown } from 'lucide-react';
import { getRiskMetrics, getRiskScore, getPortfolioHealth } from '../services/api';


interface ExpertSystemResult {

  method: string;
  knowledge_base_size: number;

  observations: {
    metric: string;
    value: string;
    condition: string;
    triggered: boolean | null;
  }[];

  initial_facts: string[];
  derived_facts: string[];

  reasoning_trace: {
    round: number;
    rule_id: string;
    premises: string[];
    conclusion: string;
    explanation: string;
  }[];

  inference_rounds: number;
  rules_triggered: number;

  status: string;
  conclusion: string;
  limitations: string[];
}


function ExpertReasoningPanel({
  expert
}: {
  expert: ExpertSystemResult | null
}) {

  const formatFact = (fact: string) =>
    fact.replace(/_/g, ' ');

  if (!expert) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <h3 className="text-base font-semibold text-white">
          AI Risk Assessment
        </h3>

        <p className="text-sm text-slate-400 mt-2">
          Expert system results are currently unavailable.
        </p>
      </div>
    );
  }

  const statusLabel =
    expert.status === 'PRIORITY_REVIEW'
      ? 'Priority Review'
      : expert.status === 'REVIEW'
        ? 'Review Suggested'
        : expert.status === 'INSUFFICIENT_DATA'
          ? 'Insufficient Data'
          : 'No Configured Rules Triggered';

  const statusColor =
    expert.status === 'PRIORITY_REVIEW'
      ? 'bg-rose-900/30 text-rose-300'
      : expert.status === 'REVIEW'
        ? 'bg-amber-900/30 text-amber-300'
        : 'bg-slate-800 text-slate-300';

  return (

    <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 space-y-5">

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">

        <div>
          <h3 className="text-lg font-semibold text-white">
            AI Risk Assessment
          </h3>

          <p className="text-xs text-slate-400 mt-1">
            Rule-based portfolio risk analysis
          </p>
        </div>

        <span className={`px-3 py-1.5 rounded-lg text-xs font-medium ${statusColor}`}>
          {statusLabel}
        </span>

      </div>
{/* Key risk findings */}
<div className="space-y-3">

  {expert.observations.filter(
    observation => observation.triggered === true
  ).length > 0 ? (

    expert.observations
      .filter(observation => observation.triggered === true)
      .map(observation => (

        <div
          key={observation.metric}
          className="flex items-start gap-3 rounded-xl border border-amber-700/20 bg-amber-950/20 p-4"
        >

          <AlertTriangle className="h-4 w-4 text-amber-400 mt-1 shrink-0" />

          <div>

            <div className="text-sm font-medium text-slate-200">
              {observation.metric}
            </div>

            <div className="text-sm text-slate-400 mt-1">
              Observed: {observation.value}
            </div>

          </div>

        </div>

      ))

  ) : (

    <div className="text-sm text-slate-400 rounded-xl bg-slate-800/40 p-4">

      {expert.observations.some(
        observation => observation.triggered === null
      )
        ? 'No observed risk thresholds were triggered, but some data is unavailable.'
        : 'No observed risk thresholds were triggered by the configured rules.'}

    </div>

  )}

</div>
<details className="rounded-xl border border-slate-700/40 bg-slate-900/40 p-4">

  <summary className="cursor-pointer text-sm font-medium text-slate-300 hover:text-white">
    View AI reasoning and rules
  </summary>

  <div className="mt-5 space-y-5">
      
      {/* Inference statistics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">

        {[
          {
            label: 'Knowledge base',
            value: expert.knowledge_base_size
          },
          {
            label: 'Initial facts',
            value: expert.initial_facts.length
          },
          {
            label: 'Rules triggered',
            value: expert.rules_triggered
          },
          {
            label: 'Inference rounds',
            value: expert.inference_rounds
          }
        ].map(item => (

          <div
            key={item.label}
            className="bg-slate-800/50 border border-slate-700/30 rounded-xl p-4"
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

      {/* Observed portfolio facts */}
      <div className="bg-slate-800/40 border border-slate-700/30 rounded-xl p-4">

        <h4 className="text-sm font-medium text-slate-200 mb-3">
          Observed Portfolio Facts
        </h4>

        <div className="overflow-x-auto">

          <table className="w-full text-sm text-left">

            <thead>
              <tr className="text-xs text-slate-400 border-b border-slate-700">
                <th className="pb-3">Metric</th>
                <th className="pb-3">Observed Value</th>
                <th className="pb-3">Condition</th>
                <th className="pb-3">Result</th>
              </tr>
            </thead>

            <tbody>

              {expert.observations.map(observation => (

                <tr
                  key={observation.metric}
                  className="border-b border-slate-700/30"
                >

                  <td className="py-3 text-slate-300">
                    {observation.metric}
                  </td>

                  <td className="py-3 text-slate-200">
                    {observation.value}
                  </td>

                  <td className="py-3 text-slate-400">
                    {observation.condition}
                  </td>

                  <td className="py-3">
                    <span className={`text-xs ${
                      observation.triggered === true
                        ? 'text-amber-400'
                        : 'text-slate-400'
                    }`}>

                      {observation.triggered === null
                        ? 'Unknown'
                        : observation.triggered
                          ? 'Triggered'
                          : 'Not triggered'}

                    </span>
                  </td>

                </tr>

              ))}

            </tbody>

          </table>

        </div>

      </div>

      {/* Forward chaining reasoning trace */}
      <div>

        <h4 className="text-sm font-medium text-slate-200 mb-3">
          Forward-Chaining Reasoning Trace
        </h4>

        {expert.reasoning_trace.length === 0 ? (

          <div className="text-sm text-slate-400 bg-slate-800/40 rounded-xl p-4">
            No new facts were inferred under the configured rules.
          </div>

        ) : (

          <div className="space-y-3">

            {expert.reasoning_trace.map((step, index) => (

              <div
                key={`${step.rule_id}-${index}`}
                className="flex items-start gap-4 border border-slate-700/30 bg-slate-800/40 rounded-xl p-4"
              >

                <div className="flex-shrink-0 w-9 h-9 rounded-full bg-blue-900/40 text-blue-300 flex items-center justify-center text-xs font-semibold">
                  {step.rule_id}
                </div>

                <div className="flex-1">

                  <div className="text-xs text-slate-400 mb-2">
                    Inference round {step.round}
                  </div>

                  <div className="text-sm text-slate-300">
                    IF {step.premises.map(formatFact).join(' + ')}
                  </div>

                  <div className="text-sm text-cyan-300 font-medium mt-1">
                    THEN {formatFact(step.conclusion)}
                  </div>

                  <p className="text-xs text-slate-400 mt-2">
                    {step.explanation}
                  </p>

                </div>

              </div>

            ))}

          </div>

        )}

      </div>

      {/* Derived facts */}
      {expert.derived_facts.length > 0 && (

        <div>

          <h4 className="text-sm font-medium text-slate-200 mb-3">
            Derived Knowledge
          </h4>

          <div className="flex flex-wrap gap-2">

            {expert.derived_facts.map(fact => (

              <span
                key={fact}
                className="px-3 py-1.5 text-xs rounded-lg bg-cyan-950/40 border border-cyan-800/30 text-cyan-300"
              >
                {formatFact(fact)}
              </span>

            ))}

          </div>

        </div>

      )}
        </div>
</details>

      {/* Final conclusion */}
      <div className="rounded-xl bg-blue-950/30 border border-blue-800/30 p-4">

        <div className="text-sm font-semibold text-blue-300">
          AI Assessment Summary
        </div>

        <p className="text-sm text-slate-300 mt-2">
          {expert.conclusion}
        </p>

        {expert.limitations.length > 0 && (

          <ul className="text-xs text-slate-400 mt-3 list-disc pl-4 space-y-1">

            {expert.limitations.map((limitation, index) => (
              <li key={index}>
                {limitation}
              </li>
            ))}

          </ul>

        )}

      </div>

    </div>

  );

}

function Skeleton({ className }: { className?: string }) {
  return <div className={`animate-pulse bg-[#1e293b] rounded-lg ${className}`} />;
}

export default function RiskHealthDiagnosticsPage({ portfolioId }: { portfolioId: number }) {
  const [metrics, setMetrics] = useState<any>(null);
  const [riskScore, setRiskScore] = useState<any>(null);
  const [health, setHealth] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const fetchingRef = useRef(false);

  const fetchAll = async () => {
    if (loading) return;
    setLoading(true);
    try {
      const [r, s, h] = await Promise.all([
        getRiskMetrics(portfolioId).then(res => res.data).catch(() => null),
        getRiskScore(portfolioId).then(res => res.data).catch(() => null),
        getPortfolioHealth(portfolioId).then(res => res.data).catch(() => null),
      ]);
      setMetrics(r);
      setRiskScore(s);
      setHealth(h);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!fetchingRef.current) {
      fetchingRef.current = true;
      fetchAll();
    }
  }, [portfolioId]);

  const exportCSV = () => {
    const rows: string[][] = [];
    rows.push(['Metric', 'Value']);
    if (metrics) {
      rows.push(['Sharpe Ratio', String(metrics.sharpe_ratio)]);
      rows.push(['Volatility %', String(metrics.volatility_pct)]);
      rows.push(['Beta', String(metrics.beta)]);
      rows.push(['VaR 95%', String(metrics.var_95)]);
      rows.push(['Diversification', String(metrics.diversification_score)]);
    }
    const csv = rows.map(r => r.map(c => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `risk-health-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportPDF = () => {

  const sections = Array.from(
    document.querySelectorAll<HTMLDetailsElement>(
      '#risk-health-diagnostics details'
    )
  );

  const previousStates = sections.map(
    section => section.open
  );

  sections.forEach(section => {
    section.open = true;
  });

  try {
    window.print();
  } finally {
    sections.forEach((section, index) => {
      section.open = previousStates[index];
    });
  }

};

  const recommendations = () => {
    const recs: { badge: string; icon?: React.ReactNode; text: string; tone?: 'warn'|'info'|'good' }[] = [];
    if (metrics) {
      if (metrics.diversification_score < 40 || metrics.sector_concentrated) {
        const largestSector = Object.entries(
          metrics.sector_allocation || {}
        ).sort(
          (a, b) => Number(b[1]) - Number(a[1])
        )[0];

        recs.push({
          badge: 'Concentration Risk',
          icon: <AlertTriangle className="h-4 w-4" />,
          text: largestSector
            ? `${largestSector[0]} represents ${Number(largestSector[1]).toFixed(1)}% of the reported portfolio allocation. Review concentration exposure.`
            : 'The portfolio has triggered a diversification or concentration warning.',
          tone: 'warn'
        });
      }
      if (metrics.sharpe_ratio < 0) {
        recs.push({ badge: 'Return Optimization', icon: <TrendingUp className="h-4 w-4" />, text: 'Consider trimming underperforming positions and reallocating to higher risk-adjusted return assets to improve Sharpe.', tone: 'info' });
      }
      if (riskScore?.level === 'High Risk') {
        recs.push({ badge: 'High Risk', icon: <ShieldAlert className="h-4 w-4" />, text: 'The configured risk assessment classifies this portfolio as high risk. Review the identified risk factors.', tone: 'warn' });
      }
    }
    if (recs.length === 0) recs.push({ badge: 'No issues detected', icon: <Activity className="h-4 w-4" />, text: 'Diagnostics are within expected ranges.', tone: 'good' });
    return recs;
  };

  if (loading || (!metrics && !health && !riskScore)) {
    return (
      <div className="space-y-6">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <div className="flex items-center justify-between">
            <div>
              <Skeleton className="h-6 w-48 mb-2" />
              <Skeleton className="h-4 w-32" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="h-10 w-10" />
              <Skeleton className="h-10 w-10" />
              <Skeleton className="h-10 w-10" />
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
              <Skeleton className="h-6 w-32 mb-4" />
              <Skeleton className="h-14 w-full mb-3" />
              <Skeleton className="h-3 w-full" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const sectorEntries = (metrics?.sector_allocation ? Object.entries(metrics.sector_allocation).map(([s, v]) => [s, Number(v)]) : []) as [string, number][];
  sectorEntries.sort(([,a],[,b]) => a < b ? 1 : a > b ? -1 : 0);

  return (
  <div id="risk-health-diagnostics" className="space-y-6">
    {/* Executive header banner */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <div>
            <div className="text-sm text-slate-400">Portfolio Health</div>
            <div className="text-2xl font-bold text-white">{health?.grade ?? '-'} — {health?.health_score ?? '-'} / 100</div>
          </div>
          <div>
            <div className="text-sm text-slate-400">
              Risk Level
            </div>

            <div className={`text-2xl font-semibold ${
              riskScore?.level === 'High Risk'
                ? 'text-rose-400'
                : riskScore?.level === 'Low Risk'
                  ? 'text-emerald-400'
                  : 'text-slate-200'
            }`}>
              {riskScore?.level ?? 'Unavailable'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button onClick={fetchAll} className="flex items-center gap-2 bg-[#185FA5] px-4 py-2 rounded-xl text-white hover:bg-[#2579cc]">
            <RefreshCcw className="h-4 w-4" /> Refresh
          </button>
          <button onClick={exportPDF} className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-800 text-slate-100 border border-slate-700">
            <FileText className="h-4 w-4" /> PDF
          </button>
          <button onClick={exportCSV} className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-800 text-slate-100 border border-slate-700">
            <FileDown className="h-4 w-4" /> CSV
          </button>
        </div>
      </div>

      {/* Primary risk metrics */}
<div className="grid grid-cols-1 md:grid-cols-2 gap-4">

  <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">

    <div className="text-sm text-slate-400">
      Historical Sharpe Ratio
    </div>

    <div className="text-3xl font-semibold text-white mt-2">
      {metrics?.sharpe_ratio ?? '—'}
    </div>

    <div className="text-xs text-slate-400 mt-2">
      {metrics?.sharpe_ratio == null
        ? 'Insufficient data'
        : metrics.sharpe_ratio < 0
          ? 'Negative historical risk-adjusted return'
          : 'Non-negative historical risk-adjusted return'}
    </div>

  </div>

  <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">

    <div className="text-sm text-slate-400">
      Annualised Volatility
    </div>

    <div className="text-3xl font-semibold text-white mt-2">
      {metrics?.volatility_pct != null
        ? `${metrics.volatility_pct}%`
        : '—'}
    </div>

    <div className="text-xs text-slate-400 mt-2">
      Historical variability of portfolio returns
    </div>

  </div>

</div>

{/* Advanced risk metrics */}
<details className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">

  <summary className="cursor-pointer text-sm font-medium text-slate-300 hover:text-white">
    View advanced risk metrics
  </summary>

  <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mt-4">

    {[
      {
        label: 'Market Beta',
        value: metrics?.beta ?? '—'
      },
      {
        label: '1-Day VaR (95%)',
        value: metrics?.var_95 != null
          ? `₹${Math.abs(metrics.var_95).toLocaleString('en-IN')}`
          : '—'
      },
      {
        label: 'Diversification Score',
        value: metrics?.diversification_score != null
          ? `${metrics.diversification_score} / 100`
          : '—'
      },
      {
        label: 'Composite Risk Score',
        value: riskScore?.score != null
          ? `${riskScore.score} / 100`
          : '—'
      },
      {
        label: 'Sharpe Quality Score',
        value: metrics?.sharpe_ratio == null
          ? '—'
          : `${
            (
              metrics?.sharpe_quality ??
              Math.max(0, Math.round(metrics.sharpe_ratio * 10))
            ).toFixed(1)
          } / 100`
      }
    ].map(item => (

      <div
        key={item.label}
        className="rounded-xl border border-slate-700/30 bg-slate-800/40 p-4"
      >

        <div className="text-xs text-slate-400">
          {item.label}
        </div>

        <div className="text-lg font-semibold text-white mt-2">
          {item.value}
        </div>

      </div>

    ))}

  </div>

  <p className="text-xs text-slate-400 mt-4">
    VaR is a statistical loss estimate, not a maximum possible loss.
  </p>

</details>

      {/* Sector exposure */}
<div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">

  <h3 className="text-base font-semibold text-white mb-4">
    Sector Exposure
  </h3>

  {sectorEntries.length > 0 ? (

    <div className="space-y-4">

      {sectorEntries.map(([sector, pct]) => (

        <div key={sector}>

          <div className="flex justify-between text-sm mb-2">

            <span className="text-slate-300">
              {sector}
            </span>

            <span className={`font-medium ${
              pct > 40
                ? 'text-amber-400'
                : 'text-slate-200'
            }`}>
              {pct.toFixed(1)}%
            </span>

          </div>

          <div className="h-2 bg-slate-700/40 rounded-full overflow-hidden">

            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${Math.max(0, Math.min(100, pct))}%`,
                background: pct > 40
                  ? '#f59e0b'
                  : '#34d399'
              }}
            />

          </div>

        </div>

      ))}

    </div>

  ) : (

    <p className="text-sm text-slate-400">
      Sector allocation data is unavailable.
    </p>

  )}

</div>

      {/* Forward-Chaining AI Expert System */}
      <ExpertReasoningPanel
        expert={metrics?.expert_system ?? null}
      />

      {/* Additional risk recommendations */}
<details
  className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5"
  open={!metrics?.expert_system}
>

  <summary className="cursor-pointer text-sm font-medium text-slate-300 hover:text-white">
    Additional risk recommendations
  </summary>

  <div className="space-y-3 mt-4">
          {recommendations().map((r, i) => (
            <div key={i} className={`flex items-start gap-3 p-3 rounded-lg ${r.tone === 'warn' ? 'bg-amber-900/30' : r.tone === 'good' ? 'bg-emerald-900/20' : 'bg-slate-800/30'}`}>
              <div className="text-slate-100 font-semibold">{r.badge}</div>
              <div className="text-slate-300 text-sm">{r.text}</div>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}
