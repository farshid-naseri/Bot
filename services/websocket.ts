import { hmacSha256 } from '../utils';
import { CoinExCredentials, WSRequest, WSResponse } from '../types';

const WS_URL = 'wss://socket.coinex.com/v2/futures';

type MessageHandler = (data: any) => void;

export class CoinExWebSocket {
  private ws: WebSocket | null = null;
  private creds: CoinExCredentials;
  private isConnected: boolean = false;
  private handlers: Map<string, MessageHandler[]> = new Map();
  private pingInterval: any;

  // Promise resolvers for initial connection and authentication
  private authResolve: (() => void) | null = null;
  private authReject: ((reason?: any) => void) | null = null;

  constructor(creds: CoinExCredentials) {
    this.creds = creds;
  }

  public connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        this.ws = new WebSocket(WS_URL);
        
        // Store resolvers to be called after Authentication success (ID: 1)
        this.authResolve = resolve;
        this.authReject = reject;

        this.ws.onopen = async () => {
          console.log("WS Connected, Sending Auth...");
          this.isConnected = true;
          this.startHeartbeat();
          try {
            await this.authenticate();
            // Note: We do NOT resolve here. We wait for the server to reply with ID 1.
          } catch (e) {
            if (this.authReject) {
                this.authReject(e);
                this.authReject = null;
                this.authResolve = null;
            }
          }
        };

        this.ws.onmessage = async (event) => {
          try {
            let payload: string;

            if (event.data instanceof Blob) {
              // CoinEx V2 sends GZIP compressed data as a Blob
              try {
                if ('DecompressionStream' in window) {
                  const ds = new DecompressionStream('gzip');
                  const decompressedStream = event.data.stream().pipeThrough(ds);
                  const response = new Response(decompressedStream);
                  payload = await response.text();
                } else {
                  // Fallback: try reading as plain text if DecompressionStream is missing
                  payload = await event.data.text();
                }
              } catch (e) {
                console.warn("Decompression failed, trying plain text:", e);
                payload = await event.data.text();
              }
            } else {
              // Text frame
              payload = event.data as string;
            }

            // console.log("WS Message:", payload);
            const response: WSResponse = JSON.parse(payload);
            this.handleMessage(response);
          } catch (e) {
            console.error('WS Parse Error', e);
          }
        };

        this.ws.onerror = (err) => {
          console.error('WS Error', err);
          this.isConnected = false;
          if (this.authReject) {
             this.authReject(new Error('WebSocket Connection Failed'));
             this.authReject = null;
             this.authResolve = null;
          }
        };

        this.ws.onclose = () => {
          console.log("WS Closed");
          this.isConnected = false;
          this.stopHeartbeat();
          if (this.authReject) {
             this.authReject(new Error('WebSocket Closed unexpectedly during auth'));
             this.authReject = null;
             this.authResolve = null;
          }
        };
      } catch (e) {
        if (this.authReject) this.authReject(e);
      }
    });
  }

  private async authenticate() {
    if (!this.ws) return;
    const timestamp = Date.now().toString();
    // V2 WS Auth: sign(timestamp)
    const signature = await hmacSha256(this.creds.secretKey, timestamp);

    const authPayload = {
      method: "server.sign",
      params: {
        access_id: this.creds.accessId,
        signed_str: signature,
        timestamp: parseInt(timestamp)
      },
      id: 1
    };

    this.ws.send(JSON.stringify(authPayload));
  }

  public subscribeMarket(markets: string[]) {
    if (!this.ws || !this.isConnected || markets.length === 0) return;
    
    // Subscribe to market state (ticker)
    const payload = {
      method: "state.subscribe",
      params: {
        market_list: markets
      },
      id: 2
    };
    this.ws.send(JSON.stringify(payload));
  }
  
  public unsubscribeMarket(markets: string[]) {
      if (!this.ws || !this.isConnected || markets.length === 0) return;
      const payload = {
          method: "state.unsubscribe",
          params: {
              market_list: markets
          },
          id: 3
      };
      this.ws.send(JSON.stringify(payload));
  }

  public subscribePositions(markets: string[] = []) {
    if (!this.ws || !this.isConnected) {
        console.warn("Attempted to subscribe to positions before connection/auth.");
        return;
    }
    console.log("Subscribing to positions...");
    const payload = {
      method: "position.subscribe",
      params: {
        market_list: markets
      },
      id: 4
    };
    this.ws.send(JSON.stringify(payload));
  }

  public unsubscribePositions(markets: string[] = []) {
    if (!this.ws || !this.isConnected) return;
    const payload = {
      method: "position.unsubscribe",
      params: {
        market_list: markets
      },
      id: 5
    };
    this.ws.send(JSON.stringify(payload));
  }

  private startHeartbeat() {
    this.pingInterval = setInterval(() => {
      if (this.ws && this.isConnected) {
        this.ws.send(JSON.stringify({ method: "server.ping", params: {}, id: 999 }));
      }
    }, 10000); // 10 seconds
  }

  private stopHeartbeat() {
    if (this.pingInterval) clearInterval(this.pingInterval);
  }

  public on(method: string, handler: MessageHandler) {
    if (!this.handlers.has(method)) {
      this.handlers.set(method, []);
    }
    this.handlers.get(method)?.push(handler);
  }

  private handleMessage(response: WSResponse) {
    // Handle auth response (ID 1)
    if (response.id === 1) {
      if (response.code === 0) {
        console.log("WebSocket Authenticated Successfully");
        if (this.authResolve) {
            this.authResolve();
            this.authResolve = null;
            this.authReject = null;
        }
      } else {
        console.error("Auth Failed:", response);
        if (this.authReject) {
            this.authReject(new Error(response.message || "Authentication Failed"));
            this.authReject = null;
            this.authResolve = null;
        }
      }
      return; // Stop processing for this message
    }

    // Handle Subscription Response (ID 4)
    if (response.id === 4) {
        if (response.code === 0 && response.data) {
             console.log("Position Subscription Successful (Snapshot Received)", response.data);
             const methodHandlers = this.handlers.get('position.update');
             if (methodHandlers) {
                 methodHandlers.forEach(h => h(response.data));
             }
        } else if (response.code === 0) {
            console.log("Position Subscription Successful (Waiting for push)");
        } else {
            console.error("Position Subscription Failed:", response.message);
        }
    }

    // Handle push updates
    if (response.method) {
      const methodHandlers = this.handlers.get(response.method);
      if (methodHandlers) {
        // CoinEx V2 push updates usually send data in 'params', regular responses in 'data'
        const payload = response.params || response.data;
        methodHandlers.forEach(h => h(payload));
      }
    }
  }

  public close() {
    if (this.ws) {
      this.ws.close();
    }
  }
}