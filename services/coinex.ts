import { hmacSha256 } from '../utils';
import { CoinExCredentials, ApiResponse, FuturesBalance, Position } from '../types';

const BASE_URL = 'https://api.coinex.com';
// Use corsproxy.io as it supports custom headers (X-COINEX-KEY) required for authentication
const CORS_PROXY = 'https://corsproxy.io/?';

export class CoinExApi {
  private creds: CoinExCredentials;

  constructor(creds: CoinExCredentials) {
    this.creds = creds;
  }

  private async request<T>(method: 'GET' | 'POST', path: string, body: any = null): Promise<T> {
    const timestamp = Date.now().toString();
    
    // Construct string to sign: method + request_path + body + timestamp
    let bodyStr = '';
    if (body) {
      bodyStr = JSON.stringify(body);
    }

    const preparedStr = method + path + bodyStr + timestamp;
    const signature = await hmacSha256(this.creds.secretKey, preparedStr);

    const headers: HeadersInit = {
      'Content-Type': 'application/json',
      'X-COINEX-KEY': this.creds.accessId,
      'X-COINEX-SIGN': signature,
      'X-COINEX-TIMESTAMP': timestamp,
    };

    // Construct the proxy URL
    const targetUrl = `${BASE_URL}${path}`;
    // Encode the target URL to ensure query parameters (like ?market_type=FUTURES) 
    // are passed as part of the proxy's query parameter, preventing parsing errors.
    const proxyUrl = `${CORS_PROXY}${encodeURIComponent(targetUrl)}`;

    try {
      const response = await fetch(proxyUrl, {
        method,
        headers,
        body: method === 'POST' ? bodyStr : undefined,
      });

      if (!response.ok) {
        const errorText = await response.text();
        // Check for specific HTML 404 from proxy
        if (errorText.includes('<!doctype html>') || errorText.includes('Not Found')) {
             throw new Error(`Proxy Error: The proxy could not reach ${targetUrl}. Status: ${response.status}`);
        }
        throw new Error(`Network Error: ${response.status} ${response.statusText} - ${errorText}`);
      }

      const json: ApiResponse<T> = await response.json();

      if (json.code !== 0) {
        throw new Error(json.message || `API Error Code: ${json.code}`);
      }

      return json.data;
    } catch (error: any) {
      console.error('API Request Failed:', error);
      throw error;
    }
  }

  public async getFuturesBalance(): Promise<FuturesBalance[]> {
    return this.request<FuturesBalance[]>('GET', '/v2/assets/futures/balance');
  }
  
  public async getOpenPositions(): Promise<Position[]> {
    // Fetch all open futures positions
    // Correct endpoint according to CoinEx V2 docs is /futures/pending-position
    return this.request<Position[]>('GET', '/v2/futures/pending-position?market_type=FUTURES&limit=100');
  }

  public async placeOrder(
    market: string, 
    side: 'buy' | 'sell', 
    type: 'limit' | 'market', 
    amount: string, 
    price?: string,
    leverage: number = 10
  ) {
    const payload: any = {
      market,
      market_type: 'FUTURES',
      side,
      type,
      amount,
    };

    if (type === 'limit' && price) {
      payload.price = price;
    }

    return this.request('POST', '/v2/futures/order', payload);
  }
  
  public async adjustLeverage(market: string, leverage: number, marginMode: 'isolated' | 'cross') {
      return this.request('POST', '/v2/futures/adjust-position-leverage', {
          market,
          market_type: 'FUTURES',
          leverage,
          margin_mode: marginMode
      });
  }

  public async setPositionTakeProfit(market: string, price: string): Promise<any> {
    return this.request('POST', '/v2/futures/set-position-take-profit', {
      market,
      market_type: 'FUTURES',
      take_profit_type: 'latest_price',
      take_profit_price: price
    });
  }

  public async setPositionStopLoss(market: string, price: string): Promise<any> {
    return this.request('POST', '/v2/futures/set-position-stop-loss', {
      market,
      market_type: 'FUTURES',
      stop_loss_type: 'latest_price',
      stop_loss_price: price
    });
  }
}