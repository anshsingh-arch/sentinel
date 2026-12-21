import type { SenderRole, WSServerEvent } from "@/lib/types";

const WS_BASE = (process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8000").replace(/\/$/, "");

export interface SentinelWSHandlers {
  onOpen?: () => void;
  onClose?: (code: number) => void;
  onReconnecting?: (attempt: number) => void;
  onEvent: (event: WSServerEvent) => void;
  /** Optional callback to fetch a fresh single-use ticket for automatic reconnection. */
  refreshTicket?: () => Promise<{ wsPath: string; ticket: string }>;
}

export class SentinelWSClient {
  private socket: WebSocket | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private intentionalClose = false;
  private reconnectAttempt = 0;

  connect(wsPath: string, ticket: string, handlers: SentinelWSHandlers): void {
    this.intentionalClose = false;
    this.clearTimers();
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }

    const url = `${WS_BASE}${wsPath}?ticket=${encodeURIComponent(ticket)}`;
    const ws = new WebSocket(url);
    this.socket = ws;

    ws.onopen = () => {
      this.reconnectAttempt = 0;
      handlers.onOpen?.();
      this.heartbeatTimer = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "ping", ts: Date.now() }));
        }
      }, 20_000);
    };

    ws.onmessage = (msg) => {
      try {
        const parsed = JSON.parse(String(msg.data)) as WSServerEvent;
        handlers.onEvent(parsed);
      } catch {
        // ignore non-JSON frames
      }
    };

    ws.onclose = (ev) => {
      this.clearHeartbeat();
      handlers.onClose?.(ev.code);
      // Automatically attempt bounded reconnection on unexpected drop
      if (
        !this.intentionalClose &&
        ev.code !== 1000 &&
        ev.code !== 1008 &&
        handlers.refreshTicket &&
        this.reconnectAttempt < 3
      ) {
        this.reconnectAttempt += 1;
        const attempt = this.reconnectAttempt;
        handlers.onReconnecting?.(attempt);
        const delayMs = Math.min(8000, 1000 * 2 ** (attempt - 1));
        this.reconnectTimer = setTimeout(() => {
          void handlers
            .refreshTicket?.()
            .then(({ wsPath: nextPath, ticket: nextTicket }) => {
              if (!this.intentionalClose) {
                this.connect(nextPath, nextTicket, handlers);
              }
            })
            .catch(() => {
              // surface handled by caller if needed
            });
        }, delayMs);
      }
    };
  }

  sendMessage(senderRole: SenderRole, content: string, clientMsgId?: string): string {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      throw new Error("WebSocket is not connected.");
    }
    const id =
      clientMsgId ??
      (typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `msg-${Date.now()}`);
    this.socket.send(
      JSON.stringify({
        type: "message.append",
        client_msg_id: id,
        sender_role: senderRole,
        content,
      }),
    );
    return id;
  }

  disconnect(): void {
    this.intentionalClose = true;
    this.clearTimers();
    if (this.socket) {
      this.socket.close(1000, "Client disconnect");
      this.socket = null;
    }
  }

  private clearHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private clearTimers(): void {
    this.clearHeartbeat();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
}
