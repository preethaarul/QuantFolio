import axios from 'axios';

// 1. Sanitize baseURL to prevent double slashes (e.g. domain.com//api/...)
const rawBaseURL = import.meta.env.VITE_API_URL || '';
const baseURL = rawBaseURL.endsWith('/') ? rawBaseURL.slice(0, -1) : rawBaseURL;

const API = axios.create({
  baseURL,
});

// 2. Automatically attach JWT token to every outgoing request
API.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// 3. Handle 401 Unauthorized responses globally
API.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      // Clear invalid/expired token and redirect to login if not already there
      localStorage.removeItem('token');
      if (!window.location.pathname.includes('/login')) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

// --- Auth ---
export const register = (data: { full_name: string; email: string; password: string }) =>
  API.post('/api/auth/register', data);

export const login = (data: { username: string; password: string }) => {
  const formData = new URLSearchParams();
  formData.append('username', data.username);
  formData.append('password', data.password);
  return API.post('/api/auth/login', formData, {
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
  });
};

// --- Portfolio (No trailing slashes) ---
export const getPortfolios = () => API.get('/api/portfolio');
export const createPortfolio = (name: string) => API.post('/api/portfolio', { name });
export const getHoldings = (portfolioId: number) => API.get(`/api/portfolio/${portfolioId}/holdings`);
export const addHolding = (
  portfolioId: number,
  data: {
    ticker: string;
    company_name: string;
    quantity: number;
    buy_price: number;
  }
) => API.post(`/api/portfolio/${portfolioId}/holdings`, data);
export const deleteHolding = (portfolioId: number, holdingId: number) =>
  API.delete(`/api/portfolio/${portfolioId}/holdings/${holdingId}`);

// --- Stocks & ML Forecasting ---
export const getStockPrice = (ticker: string) => API.get(`/api/stocks/${ticker}`);
export const getMultiplePrices = (tickers: string[]) => API.post('/api/stocks/prices', tickers);
export const searchStocks = (query: string) => API.get(`/api/stocks/search/${query}`);
export const getNewsSentiment = (ticker: string) => API.get(`/api/stocks/news/${ticker}`);
export const getStockForecast = (ticker: string) => API.get(`/api/stocks/forecast/${ticker}`);

// --- Analytics & Risk ---
export const getRiskMetrics = (portfolioId: number) => API.get(`/api/stocks/risk/${portfolioId}`);
export const getRiskScore = (portfolioId: number) => API.get(`/api/stocks/riskscore/${portfolioId}`);
export const getPortfolioHistory = (portfolioId: number) => API.get(`/api/stocks/history/${portfolioId}`);
export const getBenchmarkComparison = (portfolioId: number) => API.get(`/api/stocks/benchmark/${portfolioId}`);
export const getPortfolioHealth = (portfolioId: number) => API.get(`/api/stocks/health/${portfolioId}`);
export const whatIfSimulation = (portfolioId: number, adjustments: Record<string, number>) =>
  API.post(`/api/stocks/whatif/${portfolioId}`, adjustments);


// --- Genetic Algorithm Portfolio Optimisation ---

export interface PortfolioOptimizationResult {
  algorithm: string;
  portfolio_id: number;

  current_allocation: Record<string, number>;
  optimized_allocation: Record<string, number>;

  current_sharpe: number | null;
  new_sharpe: number | null;

  current_volatility: number;
  new_volatility: number;

  sharpe_change: number | null;
  volatility_change: number;

  current_annual_return: number;
  new_annual_return: number;

  equal_weight_metrics: {
    sharpe: number | null;
    volatility: number;
    annual_return: number;
  };

  convergence: {
    generation: number;
    fitness: number;
  }[];

  population_size: number;
  generations: number;
  mutation_rate: number;
  risk_free_rate: number;
  observations: number;
  data_as_of: string;
  simulation_only: boolean;
  message: string;
}

export const optimizePortfolio = (portfolioId: number) =>
  API.post<PortfolioOptimizationResult>(
    `/api/stocks/optimize/${portfolioId}`
  );
// --- Utility-Based Intelligent Portfolio Agent ---

export type DecisionProfile =
  | 'conservative'
  | 'balanced'
  | 'aggressive';


export type DecisionCriterion =
  | 'sharpe'
  | 'volatility'
  | 'diversification'
  | 'annual_return';


export interface DecisionExpertAssessment {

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


export interface PortfolioDecisionAction {

  id: string;

  name: string;

  allocation: Record<string, number>;

  metrics: Record<DecisionCriterion, number>;

  sector_allocation: Record<string, number>;

  expert_assessment: DecisionExpertAssessment;

  normalized_scores: Record<DecisionCriterion, number>;

  utility_contributions: Record<DecisionCriterion, number>;

  utility_score: number;

  rank: number;

}


export interface PortfolioDecisionResult {

  agent: string;

  profile: DecisionProfile;

  preference_weights: Record<DecisionCriterion, number>;

  selected_action: PortfolioDecisionAction;

  alternative_actions: PortfolioDecisionAction[];

  current_utility: number;

  utility_improvement: number;

  actions_evaluated: number;

  normalization: string;

  diversification_method: string;

  max_candidate_weight_pct: number;

  risk_free_rate: number;

  explanation: string;

  simulation_only: boolean;

  limitations: string[];

  portfolio_id: number;

  observations: number;

  data_as_of: string;

  message: string;

}


export const evaluatePortfolioDecision = (

  portfolioId: number,

  profile: DecisionProfile = 'balanced'

) =>

  API.post<PortfolioDecisionResult>(

    `/api/stocks/decision/${portfolioId}`,

    null,

    {
      params: { profile }
    }

  );
// --- AI Advisor & Chatbot ---
export const sendAIChat = (portfolioId: number, message: string) =>
  API.post(`/api/ai/chat?portfolio_id=${portfolioId}`, { message });

export default API;