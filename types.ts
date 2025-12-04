export interface CoinExCredentials {
  accessId: string;
  secretKey: string;
}

// --- API Responses ---

export interface ApiResponse<T> {
  code: number;
  message: string;
  data: T;
}

export interface FuturesBalance {
  available: string;
  frozen: string;
  margin: string;
  transferrable: string;
  unrealized_pnl: string;
  equity: string;
  ccy: string;
}

export interface Position {
  position_id: number;
  market: string;
  side: 'long' | 'short';
  margin_mode: 'cross' | 'isolated';
  open_interest: string;
  close_avbl: string;
  unrealized_pnl: string;
  realized_pnl: string;
  avg_entry_price: string;
  cml_position_value: string;
  max_position_value: string;
  take_profit_price: string;
  stop_loss_price: string;
  take_profit_type: string;
  stop_loss_type: string;
  leverage: string;
  margin_avbl: string;
  liq_price: string;
  bkr_price: string;
  adl_level: number;
  settle_price: string;
  created_at: number;
  updated_at: number;
}

// --- WebSocket ---

export interface WSRequest {
  method: string;
  params: any;
  id: number;
}

export interface WSResponse {
  id: number | null;
  code: number;
  message: string;
  data: any;
  params?: any; // Added to support V2 push notifications
  method?: string; // For push updates
}

export interface MarketStateUpdate {
  market: string;
  last: string;
  open: string;
  close: string;
  high: string;
  low: string;
  volume: string;
  value: string;
  period: number;
}

export interface PositionUpdateEvent {
  event: string;
  position: Position;
}

// --- Internal State ---

export enum MarginMode {
  ISOLATED = 'isolated',
  CROSS = 'cross'
}

export enum OrderSide {
  BUY = 'buy',
  SELL = 'sell'
}

export enum OrderType {
  LIMIT = 'limit',
  MARKET = 'market'
}

export interface ActivePosition {
  position_id: number;
  market: string;
  side: 'long' | 'short';
  open_interest: string;
  unrealized_pnl: string;
  margin_mode: string;
  leverage: string;
}

export interface ActiveStrategy {
  isActive: boolean;
  market: string;
  side: OrderSide;
  entryPrice: number;
  amount: string;
  pricePrecision: number; // Added for dynamic formatting
  
  // Strategy Config
  tpPercent: number;
  slPercent: number;
  trailingEnabled: boolean;
  trailingPercent: number;
  trailingValue: number; // The calculated price delta (Entry * Trailing%)
  
  // Current State
  currentTpPrice: number;
  currentSlPrice: number;
  nextMoveTriggerPrice: number;
}