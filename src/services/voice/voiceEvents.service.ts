import { getRtcBase, toWsBase } from "@/lib/api-base";

/** No login token here: addresses end up in server logs. It goes in the first message. */
export function voiceWsUrl(): string {
  const http = getRtcBase();
  const ws = toWsBase(http) || `${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}`;
  return `${ws}/rtc/voice`;
}

export type VoiceSock = {
  /** False when the socket is not open and the message was dropped. */
  send: (msg: Record<string, unknown>) => boolean;
  /** False when this audio was dropped: not connected, or the connection is too slow to keep up. */
  sendBinary: (buf: ArrayBuffer) => boolean;
  close: () => void;
};

export function connectVoiceEvents(
  onEvent: (msg: Record<string, unknown>) => void,
  onClose: () => void,
  onOpen?: () => void,
  onError?: () => void,
  onBinary?: (buf: ArrayBuffer) => void,
): VoiceSock {
  const ws = new WebSocket(voiceWsUrl());
  ws.binaryType = "arraybuffer";
  ws.onopen = () => onOpen?.();
  ws.onmessage = (ev) => {
    const data = ev.data;
    if (data instanceof ArrayBuffer) {
      onBinary?.(data);
      return;
    }
    if (data instanceof Blob) {
      void data.arrayBuffer().then((buf) => onBinary?.(buf));
      return;
    }
    try {
      onEvent(JSON.parse(String(data)) as Record<string, unknown>);
    } catch {
      /* ignore */
    }
  };
  ws.onerror = () => onError?.();
  ws.onclose = onClose;
  return {
    send(msg) {
      if (ws.readyState !== WebSocket.OPEN) return false;
      ws.send(JSON.stringify(msg));
      return true;
    },
    sendBinary(buf) {
      if (ws.readyState !== WebSocket.OPEN) return false;
      // Interrupt and session messages share this socket. A multi-minute PCM
      // backlog keeps them stuck behind audio the server will never catch up to.
      if (ws.bufferedAmount > 64 * 1024) return false;
      ws.send(buf);
      return true;
    },
    close() {
      ws.onclose = null;
      ws.onerror = null;
      ws.onopen = null;
      if (ws.readyState === WebSocket.CONNECTING) {
        ws.addEventListener("open", () => ws.close(), { once: true });
      } else if (ws.readyState === WebSocket.OPEN) {
        ws.close();
      }
    },
  };
}
