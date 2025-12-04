import React, { useState, useEffect, useRef } from 'react';
import { CoinExApi } from './services/coinex';
import { CoinExWebSocket } from './services/websocket';
import { FuturesBalance, MarketStateUpdate, OrderSide, MarginMode, ActiveStrategy, Position, PositionUpdateEvent } from './types';
import { formatMoney } from './utils';

// --- Constants ---

const POPULAR_MARKETS = [
  "BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "XRPUSDT", 
  "ADAUSDT", "DOGEUSDT", "AVAXUSDT", "TRXUSDT", "LINKUSDT"
];

// --- Sub-components for structure ---

const Header = ({ isConnected, balance }: { isConnected: boolean; balance: string }) => (
  <header className="bg-slate-850 border-b border-slate-800 p-4 flex justify-between items-center shadow-lg">
    <div className="flex items-center space-x-3">
      <div className="text-2xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-emerald-400 to-cyan-400">
        CoinExBot
      </div>
      <div className={`px-2 py-0.5 rounded-full text-xs font-mono border ${isConnected ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400' : 'border-rose-500/30 bg-rose-500/10 text-rose-400'}`}>
        {isConnected ? 'WS CONNECTED' : 'DISCONNECTED'}
      </div>
    </div>
    <div className="flex flex-col items-end">
      <span className="text-slate-400 text-xs uppercase tracking-wider">Total Equity (USDT)</span>
      <span className="text-xl font-mono text-white font-semibold tracking-tight">
        {balance}
      </span>
    </div>
  </header>
);

const MarketTicker = ({ market, price }: { market: string; price: string }) => (
  <div className="bg-slate-850 rounded-xl border border-slate-800 p-6 flex flex-col items-center justify-center shadow-lg relative overflow-hidden group">
    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-emerald-500 to-cyan-500 opacity-50 group-hover:opacity-100 transition-opacity"></div>
    <h3 className="text-slate-400 text-sm font-bold uppercase mb-2 tracking-widest">{market} PERP</h3>
    <div className="text-5xl font-mono text-white font-bold tracking-tighter">
      {price === '---' ? <span className="animate-pulse">---</span> : price}
    </div>
    <div className="mt-2 text-xs text-slate-500">Real-time Index Price</div>
  </div>
);

// --- New Positions Table Component ---
const PositionsTable = ({ positions, prices }: { positions: Position[], prices: Record<string, string> }) => {
    // Double check filter to ensure no zero positions show up
    const activePositions = positions.filter(p => parseFloat(p.open_interest) > 0.00000001);

    return (
        <div className="w-full overflow-x-auto">
            <table className="w-full text-left border-collapse">
                <thead>
                    <tr className="text-[10px] text-slate-500 uppercase tracking-wider border-b border-slate-800">
                        <th className="p-4 font-bold">Market</th>
                        <th className="p-4 font-bold">Side / Lev</th>
                        <th className="p-4 font-bold text-right">Size</th>
                        <th className="p-4 font-bold text-right">Entry Price</th>
                        <th className="p-4 font-bold text-right">Mark Price</th>
                        <th className="p-4 font-bold text-right">Liq. Price</th>
                        <th className="p-4 font-bold text-right">Margin</th>
                        <th className="p-4 font-bold text-right">Unrealized PnL</th>
                        <th className="p-4 font-bold text-right">ROE %</th>
                    </tr>
                </thead>
                <tbody>
                    {activePositions.map((pos) => {
                        const marketPriceStr = prices[pos.market];
                        const marketPrice = marketPriceStr ? parseFloat(marketPriceStr) : 0;
                        const entryPrice = parseFloat(pos.avg_entry_price);
                        const amount = parseFloat(pos.open_interest);
                        const margin = parseFloat(pos.margin_avbl);
                        
                        // Calculate Live PnL if price is available, otherwise use API snapshot
                        let pnl = parseFloat(pos.unrealized_pnl);
                        if (marketPrice > 0) {
                            if (pos.side === 'long') {
                                pnl = (marketPrice - entryPrice) * amount;
                            } else {
                                pnl = (entryPrice - marketPrice) * amount;
                            }
                        }

                        // ROI Calculation
                        const roe = margin > 0 ? (pnl / margin) * 100 : 0;

                        const isLong = pos.side === 'long';
                        const pnlColor = pnl >= 0 ? 'text-emerald-400' : 'text-rose-400';
                        const sideBadge = isLong 
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                            : 'bg-rose-500/10 text-rose-400 border border-rose-500/20';

                        return (
                            <tr key={pos.position_id} className="border-b border-slate-800/50 hover:bg-slate-800/30 transition-colors font-mono text-sm">
                                <td className="p-4 font-bold text-white whitespace-nowrap">{pos.market}</td>
                                <td className="p-4 whitespace-nowrap">
                                    <span className={`px-2 py-1 rounded text-[10px] uppercase font-bold ${sideBadge}`}>
                                        {pos.side} {pos.leverage}x
                                    </span>
                                </td>
                                <td className="p-4 text-right text-slate-300">{amount}</td>
                                <td className="p-4 text-right text-slate-300">{entryPrice.toFixed(4)}</td>
                                <td className="p-4 text-right text-amber-400/90 font-medium">
                                    {marketPrice > 0 ? marketPrice.toFixed(4) : '---'}
                                </td>
                                <td className="p-4 text-right text-rose-400/80">{parseFloat(pos.liq_price).toFixed(4)}</td>
                                <td className="p-4 text-right text-slate-400">{margin.toFixed(2)}</td>
                                <td className={`p-4 text-right font-bold ${pnlColor}`}>
                                    {pnl > 0 ? '+' : ''}{pnl.toFixed(4)} <span className="text-[10px] text-slate-600 font-normal">USDT</span>
                                </td>
                                <td className={`p-4 text-right font-bold ${pnlColor}`}>
                                    {roe.toFixed(2)}%
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
};

const MarketCombobox = ({ value, onChange }: { value: string, onChange: (val: string) => void }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState(value);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setQuery(value);
  }, [value]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setQuery(value);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [value]);

  const filtered = POPULAR_MARKETS.filter(m => m.toLowerCase().includes(query.toLowerCase()));

  const handleSelect = (market: string) => {
    onChange(market);
    setQuery(market);
    setIsOpen(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSelect(query.toUpperCase());
  };

  return (
    <div className="relative group z-50" ref={containerRef}>
      <form onSubmit={handleSubmit}>
        <input
          type="text"
          value={query}
          onChange={(e) => {
             setQuery(e.target.value.toUpperCase());
             setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          className="bg-slate-950 border border-slate-800 text-white rounded-lg px-4 py-2 font-mono focus:outline-none focus:border-emerald-500 w-48 uppercase transition-colors"
          placeholder="Select Market"
        />
      </form>
      {isOpen && (
        <div className="absolute top-full left-0 mt-1 w-48 bg-slate-900 border border-slate-800 rounded-lg shadow-xl overflow-hidden max-h-60 overflow-y-auto">
            {filtered.map(m => (
                <div 
                    key={m}
                    className="px-4 py-2 hover:bg-slate-800 cursor-pointer text-sm font-mono text-slate-300 hover:text-white border-l-2 border-transparent hover:border-emerald-500"
                    onClick={() => handleSelect(m)}
                >
                    {m}
                </div>
            ))}
            {filtered.length === 0 && (
                 <div 
                    className="px-4 py-2 hover:bg-slate-800 cursor-pointer text-sm font-mono text-emerald-400"
                    onClick={() => handleSelect(query.toUpperCase())}
                >
                    Use Custom: {query}
                </div>
            )}
        </div>
      )}
    </div>
  );
};

const LoginForm = ({ onLogin, loading }: { onLogin: (id: string, secret: string) => void; loading: boolean }) => {
  const [id, setId] = useState('');
  const [secret, setSecret] = useState('');

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-800 via-slate-950 to-slate-950">
      <div className="bg-slate-900 border border-slate-800 p-8 rounded-2xl shadow-2xl w-full max-w-md backdrop-blur-sm">
        <h1 className="text-3xl font-bold text-white mb-6 text-center">Bot Access</h1>
        <div className="space-y-4">
          <div>
            <label className="block text-slate-400 text-sm mb-2 ml-1">Access ID</label>
            <input 
              type="text" 
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-white focus:outline-none focus:border-emerald-500 transition-colors font-mono"
              value={id}
              onChange={(e) => setId(e.target.value)}
              placeholder="Ex: A1B2C3D4..."
            />
          </div>
          <div>
            <label className="block text-slate-400 text-sm mb-2 ml-1">Secret Key</label>
            <input 
              type="password" 
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-white focus:outline-none focus:border-emerald-500 transition-colors font-mono"
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              placeholder="••••••••••••••••"
            />
          </div>
          <button 
            onClick={() => onLogin(id, secret)}
            disabled={loading || !id || !secret}
            className="w-full mt-4 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 px-4 rounded-xl shadow-[0_4px_0_rgb(6,95,70)] active:shadow-none active:translate-y-[4px] border-b-0 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Connecting...' : 'Initialize Robot'}
          </button>
        </div>
        <p className="mt-6 text-center text-xs text-slate-600">
          Secure connection to CoinEx Futures V2 API
        </p>
      </div>
    </div>
  );
};

// --- Main App ---

const App: React.FC = () => {
  // Credentials
  const [accessId, setAccessId] = useState('');
  const [secretKey, setSecretKey] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Connection State
  const [wsConnected, setWsConnected] = useState(false);
  const wsRef = useRef<CoinExWebSocket | null>(null);
  const apiRef = useRef<CoinExApi | null>(null);

  // Market Data
  const [market, setMarket] = useState('BTCUSDT');
  const marketRef = useRef('BTCUSDT'); 
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [balance, setBalance] = useState('0.00');
  
  // Trading State
  const [amount, setAmount] = useState('');
  const [leverage, setLeverage] = useState(10);
  const [marginMode, setMarginMode] = useState<MarginMode>(MarginMode.CROSS);
  const [orderLoading, setOrderLoading] = useState(false);
  const [positions, setPositions] = useState<Map<string, Position>>(new Map());

  // Strategy Config
  const [tpPercent, setTpPercent] = useState('');
  const [slPercent, setSlPercent] = useState('');
  const [trailingEnabled, setTrailingEnabled] = useState(false);
  const [trailingPercent, setTrailingPercent] = useState('');

  // Active Strategy State
  const strategyRef = useRef<ActiveStrategy | null>(null);
  const [strategyStatus, setStrategyStatus] = useState('Idle');

  const getPricePrecision = (priceStr: string) => {
    if (!priceStr || priceStr === '---') return 2;
    return priceStr.includes('.') ? priceStr.split('.')[1].length : 0;
  };

  useEffect(() => {
    marketRef.current = market;
  }, [market]);

  // --- Trailing Stop Monitor ---
  useEffect(() => {
    const currentPriceStr = prices[market];
    if (!strategyRef.current || !strategyRef.current.isActive || !strategyRef.current.trailingEnabled || !currentPriceStr || !apiRef.current) return;

    const currentPrice = parseFloat(currentPriceStr);
    const strategy = strategyRef.current;
    
    if (strategy.market !== market) return;

    let triggered = false;

    if (strategy.side === OrderSide.BUY) {
        if (currentPrice >= strategy.nextMoveTriggerPrice) triggered = true;
    } else {
        if (currentPrice <= strategy.nextMoveTriggerPrice) triggered = true;
    }

    if (triggered) {
        handleTrailingUpdate(strategy, currentPrice);
    }

  }, [prices, market]);

  const handleTrailingUpdate = async (strategy: ActiveStrategy, currentPrice: number) => {
      if (!apiRef.current) return;
      setStrategyStatus('Executing Trailing Stop Update...');

      const delta = strategy.trailingValue;
      const isLong = strategy.side === OrderSide.BUY;
      const precision = strategy.pricePrecision;

      let newTp: number;
      let newSl: number;
      let nextTrigger: number;
      
      const currentTrigger = strategy.nextMoveTriggerPrice;

      if (isLong) {
          newTp = strategy.currentTpPrice + delta;
          newSl = currentTrigger - (delta * 0.2);
          nextTrigger = currentTrigger + delta;
      } else {
          newTp = strategy.currentTpPrice - delta;
          newSl = currentTrigger + (delta * 0.2);
          nextTrigger = currentTrigger - delta;
      }

      console.log(`Trailing Triggered. New SL: ${newSl.toFixed(precision)}`);

      try {
          await apiRef.current.setPositionTakeProfit(strategy.market, newTp.toFixed(precision));
          await apiRef.current.setPositionStopLoss(strategy.market, newSl.toFixed(precision));

          strategyRef.current = {
              ...strategy,
              currentTpPrice: newTp,
              currentSlPrice: newSl,
              nextMoveTriggerPrice: nextTrigger
          };
          setStrategyStatus(`Trailing Updated @ ${currentPrice} (New SL: ${newSl.toFixed(precision)})`);
      } catch (e: any) {
          console.error("Trailing update failed", e);
          setStrategyStatus(`Error: ${e.message} - Retrying...`);
          // SELF-HEALING (WS ONLY): Resubscribe to positions to force a refresh if the position might be closed
          if (wsRef.current) {
              console.log("Triggering WS Position resubscription due to error...");
              wsRef.current.subscribePositions([]);
          }
      }
  };

  const handleLogin = async (id: string, secret: string) => {
    setIsLoggingIn(true);
    try {
      const api = new CoinExApi({ accessId: id, secretKey: secret });
      apiRef.current = api;

      const balances = await api.getFuturesBalance();
      const usdt = balances.find(b => b.ccy === 'USDT');
      setBalance(formatMoney(usdt?.available || '0'));

      const ws = new CoinExWebSocket({ accessId: id, secretKey: secret });
      await ws.connect();
      wsRef.current = ws;
      setWsConnected(true);

      setAccessId(id);
      setSecretKey(secret);
      setIsAuthenticated(true);

      ws.on('state.update', (data: any) => {
        if (data.state_list && data.state_list.length > 0) {
          setPrices(prev => {
              const next = { ...prev };
              data.state_list.forEach((update: MarketStateUpdate) => {
                  next[update.market] = update.last;
              });
              return next;
          });
        }
      });
      
      // Improved Position Update Handler
      ws.on('position.update', (data: any) => {
         console.log('WS position.update raw:', data);
         
         const handleSinglePosition = (p: any) => {
             if (!p || typeof p !== 'object' || !p.market) return;
             
             // Open Interest might be "0", 0, or "0.0000"
             const openInterest = parseFloat(p.open_interest);
             
             setPositions(prev => {
                 const newMap = new Map(prev);
                 // Strictly remove if open interest is zero
                 if (isNaN(openInterest) || openInterest <= 0.00000001) { 
                     console.log(`WS: Removing position for ${p.market}`);
                     newMap.delete(p.market);
                 } else {
                     console.log(`WS: Updating position for ${p.market}`);
                     newMap.set(p.market, p as Position);
                 }
                 return newMap;
             });

             if (strategyRef.current && strategyRef.current.isActive) {
                 if (strategyRef.current.market === p.market && openInterest <= 0.00000001) {
                     strategyRef.current = null;
                     setStrategyStatus('Position Closed (WS Event)');
                 }
             }
         };

         // Recursive finder for "position" objects in strange payloads
         const findAndHandlePositions = (obj: any) => {
             if (!obj) return;
             
             // If array, iterate (Snapshot usually comes as an array)
             if (Array.isArray(obj)) {
                 obj.forEach(findAndHandlePositions);
                 return;
             }

             // If object has 'market' and 'open_interest', it's likely a position directly
             if (obj.market && (obj.open_interest !== undefined)) {
                 handleSinglePosition(obj);
             }

             // If object has 'position' key, recurse into it (Push Event structure)
             if (obj.position) {
                 findAndHandlePositions(obj.position);
             }
         };

         findAndHandlePositions(data);
      });

      // Init subscription: Should trigger an immediate update or subsequent push
      // We rely on the WebSocket handling ID 4 response to feed into position.update handler
      // or subsequent push events.
      ws.subscribePositions([]);

    } catch (err: any) {
      alert(`Connection failed: ${err.message}`);
      setWsConnected(false);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handlePlaceOrder = async (side: OrderSide) => {
    if (!apiRef.current) return;
    const currentPriceStr = prices[market];
    if (!currentPriceStr || currentPriceStr === '---') {
        alert('Waiting for price data...');
        return;
    }

    if (!tpPercent || !slPercent) {
        alert("Please set Take Profit and Stop Loss percentages.");
        return;
    }
    if (trailingEnabled && !trailingPercent) {
        alert("Please set Trailing Stop percentage.");
        return;
    }

    setOrderLoading(true);
    setStrategyStatus('Placing Order...');
    
    try {
      try {
        await apiRef.current.adjustLeverage(market, leverage, marginMode);
      } catch (e) {
        console.warn("Leverage issue:", e);
      }

      await apiRef.current.placeOrder(market, side, 'market', amount);
      
      const currentPriceVal = parseFloat(currentPriceStr);
      const precision = getPricePrecision(currentPriceStr);
      const tpP = parseFloat(tpPercent) / 100;
      const slP = parseFloat(slPercent) / 100;
      
      let initialTp: number;
      let initialSl: number;
      
      if (side === OrderSide.BUY) {
          initialTp = currentPriceVal * (1 + tpP);
          initialSl = currentPriceVal * (1 - slP);
      } else {
          initialTp = currentPriceVal * (1 - tpP);
          initialSl = currentPriceVal * (1 + slP);
      }

      await apiRef.current.setPositionTakeProfit(market, initialTp.toFixed(precision));
      await apiRef.current.setPositionStopLoss(market, initialSl.toFixed(precision));

      let trailConfig = {
          enabled: false,
          percent: 0,
          value: 0,
          nextTrigger: 0
      };

      if (trailingEnabled) {
          const trP = parseFloat(trailingPercent) / 100;
          const trValue = currentPriceVal * trP;
          
          trailConfig = {
              enabled: true,
              percent: trP,
              value: trValue,
              nextTrigger: side === OrderSide.BUY 
                  ? currentPriceVal + trValue 
                  : currentPriceVal - trValue
          };
      }

      strategyRef.current = {
          isActive: true,
          market,
          side,
          entryPrice: currentPriceVal,
          amount,
          pricePrecision: precision,
          
          tpPercent: tpP,
          slPercent: slP,
          trailingEnabled: trailConfig.enabled,
          trailingPercent: trailConfig.percent,
          trailingValue: trailConfig.value,

          currentTpPrice: initialTp,
          currentSlPrice: initialSl,
          nextMoveTriggerPrice: trailConfig.nextTrigger
      };

      setStrategyStatus(trailingEnabled ? 'Active: Monitoring Trailing Stop' : 'Order Placed (No Trailing)');
      alert(`${side.toUpperCase()} Order Placed with TP/SL!`);
      
      const balances = await apiRef.current.getFuturesBalance();
      const usdt = balances.find(b => b.ccy === 'USDT');
      setBalance(formatMoney(usdt?.available || '0'));
      
      // We do not manually sync positions via REST.
      // We rely on WS to pick up the new position creation.

    } catch (err: any) {
      alert(`Order Failed: ${err.message}`);
      setStrategyStatus('Failed');
    } finally {
      setOrderLoading(false);
    }
  };

  useEffect(() => {
    if (wsRef.current && isAuthenticated) {
        const neededMarkets = new Set<string>();
        neededMarkets.add(market);
        
        // Only add valid positions to subscription list
        positions.forEach((p, key) => {
            if (parseFloat(p.open_interest) > 0.00000001) {
                neededMarkets.add(key);
            }
        });

        const marketsList = Array.from(neededMarkets);
        if (marketsList.length > 0) {
            wsRef.current.subscribeMarket(marketsList);
        }
    }
  }, [market, positions, isAuthenticated]);

  if (!isAuthenticated) {
    return <LoginForm onLogin={handleLogin} loading={isLoggingIn} />;
  }

  const currentPrice = prices[market] || '---';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 font-sans selection:bg-emerald-500/30">
      <Header isConnected={wsConnected} balance={balance} />

      <main className="max-w-7xl mx-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Chart/Price Area */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          {/* Top Bar: Market Selection */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <span className="text-slate-400 font-medium">Market</span>
              <MarketCombobox value={market} onChange={setMarket} />
            </div>
            <div className="text-slate-500 text-sm">CoinEx Futures V2</div>
          </div>

          {/* Price Display */}
          <MarketTicker market={market} price={currentPrice} />

          {/* Live Positions Table */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-0 relative overflow-hidden flex flex-col min-h-[150px]">
            <h3 className="text-slate-400 text-sm font-bold uppercase p-4 tracking-wider border-b border-slate-800 flex justify-between items-center">
                <span>Open Positions</span>
                <span className="bg-slate-800 text-white text-xs px-2 py-0.5 rounded ml-2">
                    {Array.from(positions.values()).filter(p => parseFloat(p.open_interest) > 0.00000001).length}
                </span>
            </h3>
            {/* Filtered in renderer to ensure no ghost positions appear */}
            {Array.from(positions.values()).filter(p => parseFloat(p.open_interest) > 0.00000001).length === 0 ? (
                <div className="p-10 text-center text-slate-600 text-sm italic">
                    No active positions (WS Connected)
                </div>
            ) : (
                <PositionsTable positions={Array.from(positions.values())} prices={prices} />
            )}
          </div>

          {/* Strategy Logs */}
          <div className="flex-1 bg-slate-900 border border-slate-800 rounded-xl p-6 relative overflow-hidden">
            <h3 className="text-slate-400 text-sm font-bold uppercase mb-4 tracking-wider border-b border-slate-800 pb-2">Active Strategy Log</h3>
             <div className="font-mono text-sm space-y-3">
                <div className="flex justify-between items-center">
                    <span className="text-slate-500">Status</span>
                    <span className={strategyStatus.includes('Error') || strategyStatus.includes('Closed') || strategyStatus.includes('Stopped') ? 'text-rose-400' : 'text-emerald-400'}>{strategyStatus}</span>
                </div>
                {strategyRef.current && (
                    <div className="grid grid-cols-2 gap-4 pt-2">
                        <div>
                            <span className="text-slate-500 block text-xs">Entry Price</span>
                            <span className="text-white">{strategyRef.current.entryPrice.toFixed(strategyRef.current.pricePrecision)}</span>
                        </div>
                         <div>
                            <span className="text-slate-500 block text-xs">Side</span>
                            <span className={strategyRef.current.side === OrderSide.BUY ? 'text-emerald-400' : 'text-rose-400'}>
                                {strategyRef.current.side.toUpperCase()}
                            </span>
                        </div>
                        <div>
                            <span className="text-slate-500 block text-xs">Current TP</span>
                            <span className="text-emerald-400 font-bold">{strategyRef.current.currentTpPrice.toFixed(strategyRef.current.pricePrecision)}</span>
                        </div>
                        <div>
                            <span className="text-slate-500 block text-xs">Current SL</span>
                            <span className="text-rose-400 font-bold">{strategyRef.current.currentSlPrice.toFixed(strategyRef.current.pricePrecision)}</span>
                        </div>
                        {strategyRef.current.trailingEnabled && (
                            <div className="col-span-2 border-t border-slate-800 pt-2 mt-2">
                                <div className="flex justify-between">
                                    <span className="text-slate-500">Next Trailing Trigger</span>
                                    <span className="text-amber-400">{strategyRef.current.nextMoveTriggerPrice.toFixed(strategyRef.current.pricePrecision)}</span>
                                </div>
                                <div className="text-[10px] text-slate-600 mt-1">
                                    Step: {strategyRef.current.trailingValue.toFixed(strategyRef.current.pricePrecision)} ({strategyRef.current.trailingPercent * 100}%)
                                </div>
                            </div>
                        )}
                    </div>
                )}
                {!strategyRef.current && <span className="text-slate-600 italic">No active strategy running.</span>}
            </div>
          </div>
        </div>

        {/* Right Column: Trading Controls */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-xl relative">
            
            <h2 className="text-xl font-bold text-white mb-6 flex items-center gap-2">
              <span className="w-1 h-6 bg-emerald-500 rounded-full"></span>
              Open Position
            </h2>

            {/* Margin & Leverage */}
            <div className="grid grid-cols-2 gap-4 mb-6">
                 <div>
                    <label className="text-[10px] text-slate-500 uppercase font-bold tracking-wider mb-2 block">Margin</label>
                    <select 
                        value={marginMode}
                        onChange={(e) => setMarginMode(e.target.value as MarginMode)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs text-white outline-none"
                    >
                        <option value={MarginMode.CROSS}>Cross</option>
                        <option value={MarginMode.ISOLATED}>Isolated</option>
                    </select>
                </div>
                <div>
                     <label className="text-[10px] text-slate-500 uppercase font-bold tracking-wider mb-2 block">Lev: <span className="text-emerald-400">{leverage}x</span></label>
                     <input 
                        type="range" 
                        min="1" 
                        max="100" 
                        value={leverage} 
                        onChange={(e) => setLeverage(Number(e.target.value))}
                        className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                    />
                </div>
            </div>

            {/* Amount */}
            <div className="mb-6">
              <label className="text-xs text-slate-400 uppercase font-bold tracking-wider mb-2 block">Amount ({market.replace('USDT', '')})</label>
              <div className="relative">
                <input 
                  type="number" 
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl py-3 pl-4 pr-16 text-white font-mono text-lg focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all"
                />
                <div className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-500 text-sm font-bold">
                  {market.replace('USDT', '')}
                </div>
              </div>
            </div>

            {/* Strategy Inputs */}
            <div className="bg-slate-950 rounded-xl p-4 border border-slate-800 mb-6 space-y-4">
                <div className="flex items-center gap-2 mb-1">
                    <svg className="w-4 h-4 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" /></svg>
                    <span className="text-xs font-bold text-slate-300 uppercase tracking-wide">Strategy</span>
                </div>
                
                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label className="text-[10px] text-slate-500 block mb-1">Take Profit %</label>
                        <div className="relative">
                            <input 
                                type="number" 
                                value={tpPercent}
                                onChange={(e) => setTpPercent(e.target.value)}
                                placeholder="10"
                                className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-emerald-400 font-mono text-sm focus:border-emerald-500 outline-none"
                            />
                            <span className="absolute right-2 top-2 text-slate-600 text-xs">%</span>
                        </div>
                    </div>
                    <div>
                        <label className="text-[10px] text-slate-500 block mb-1">Stop Loss %</label>
                        <div className="relative">
                            <input 
                                type="number" 
                                value={slPercent}
                                onChange={(e) => setSlPercent(e.target.value)}
                                placeholder="5"
                                className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-rose-400 font-mono text-sm focus:border-rose-500 outline-none"
                            />
                             <span className="absolute right-2 top-2 text-slate-600 text-xs">%</span>
                        </div>
                    </div>
                </div>

                <div className="pt-2 border-t border-slate-900">
                    <div className="flex items-center gap-2 mb-2">
                        <input 
                            type="checkbox" 
                            id="trailing"
                            checked={trailingEnabled}
                            onChange={(e) => setTrailingEnabled(e.target.checked)}
                            className="w-4 h-4 rounded border-slate-700 bg-slate-900 text-emerald-500 focus:ring-emerald-500/20"
                        />
                        <label htmlFor="trailing" className="text-xs text-slate-400 cursor-pointer select-none">Enable Trailing Stop</label>
                    </div>
                    
                    {trailingEnabled && (
                         <div className="animate-in fade-in slide-in-from-top-1 duration-200">
                             <div className="relative">
                                <input 
                                    type="number" 
                                    value={trailingPercent}
                                    onChange={(e) => setTrailingPercent(e.target.value)}
                                    placeholder="Trailing Step % (e.g. 5)"
                                    className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-amber-400 font-mono text-sm focus:border-amber-500 outline-none pl-3"
                                />
                                <span className="absolute right-3 top-2 text-slate-600 text-xs">%</span>
                            </div>
                            <p className="text-[10px] text-slate-600 mt-1 pl-1 leading-tight">
                                Updates TP (+100% step) and SL (+80% step) when price moves favorably by step %.
                            </p>
                        </div>
                    )}
                </div>
            </div>

            {/* Action Buttons */}
            <div className="grid grid-cols-2 gap-4">
              <button 
                onClick={() => handlePlaceOrder(OrderSide.BUY)}
                disabled={orderLoading || !amount || !tpPercent || !slPercent}
                className="group relative bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-4 px-4 rounded-xl shadow-[0_4px_0_rgb(6,95,70)] active:shadow-none active:translate-y-[4px] border-b-0 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <div className="flex flex-col items-center">
                  <span className="text-lg">Long</span>
                  <span className="text-[10px] uppercase opacity-75 font-medium tracking-wider">Buy Order</span>
                </div>
                <div className="absolute inset-0 rounded-xl ring-2 ring-white/10 group-hover:ring-white/30 transition-all"></div>
              </button>

              <button 
                onClick={() => handlePlaceOrder(OrderSide.SELL)}
                disabled={orderLoading || !amount || !tpPercent || !slPercent}
                className="group relative bg-rose-600 hover:bg-rose-500 text-white font-bold py-4 px-4 rounded-xl shadow-[0_4px_0_rgb(159,18,57)] active:shadow-none active:translate-y-[4px] border-b-0 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <div className="flex flex-col items-center">
                  <span className="text-lg">Short</span>
                  <span className="text-[10px] uppercase opacity-75 font-medium tracking-wider">Sell Order</span>
                </div>
                <div className="absolute inset-0 rounded-xl ring-2 ring-white/10 group-hover:ring-white/30 transition-all"></div>
              </button>
            </div>

          </div>
        </div>
      </main>
    </div>
  );
};

export default App;