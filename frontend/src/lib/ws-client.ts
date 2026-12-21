import type { SenderRole, WSServerEvent } from "@/lib/types";

const WS_BASE = (process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8000").replace(/\/$/, "");

export interface SentinelWSHandlers {
  onOpen?: () => void;
  onClose?: (code: number) => void;
  onEvent: (event: WSServerEvent) => void;
}

export class SentinelWSClient {
  private socket: WebSocket | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;

  connect(wsPath: string, ticket: string, handlers: SentinelWSHandlers): void {
    this.disconnect();
    const url = `${WS_BASE}${wsPath}?ticket=${encodeURIComponent(ticket)}`;
    const ws = new WebSocket(url);
    this.socket = ws;

    ws.onopen = () => {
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
    };
  }

  sendMessage(senderRole: SenderRole, content: string): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      throw new Error("WebSocket is not connected.");
    }
    const clientMsgId =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `msg-${Date.now()}`;
    this.socket.send(
      JSON.stringify({
        type: "message.append",
        client_msg_id: clientMsgId,
        sender_role: senderRole,
        content,
      }),
    );
  }

  disconnect(): void {
    this.clearHeartbeat();
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
  }

  private clearHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }
}
