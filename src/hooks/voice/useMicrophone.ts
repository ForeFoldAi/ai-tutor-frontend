function micErrorCode(err: unknown): string {
  const name = err instanceof DOMException ? err.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") return "denied";
  if (name === "NotFoundError") return "missing";
  if (name === "NotReadableError") return "inuse";
  return "error";
}

/** Some browsers / embedded views never answer the permission prompt: give up after this. */
const MIC_PROMPT_TIMEOUT_MS = 12_000;

export async function requestMicrophone(timeoutMs = MIC_PROMPT_TIMEOUT_MS): Promise<MediaStream> {
  let timer = 0;
  let timedOut = false;
  const timeout = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => {
      timedOut = true;
      reject(Object.assign(new Error("timeout"), { code: "timeout" }));
    }, timeoutMs);
  });
  const ask = openMicrophone().then((stream) => {
    // Granted after we already gave up: release it so the mic light goes off.
    if (timedOut) stopStream(stream);
    return stream;
  });
  try {
    return await Promise.race([ask, timeout]);
  } finally {
    window.clearTimeout(timer);
  }
}

async function openMicrophone(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw Object.assign(new Error("unsupported"), { code: "unsupported" });
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  } catch (err) {
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (fallbackErr) {
      throw Object.assign(fallbackErr instanceof Error ? fallbackErr : new Error("mic"), {
        code: micErrorCode(fallbackErr),
      });
    }
  }
}

export function stopStream(stream: MediaStream | null): void {
  stream?.getTracks().forEach((t) => t.stop());
}
