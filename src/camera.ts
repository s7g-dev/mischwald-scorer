const CHECK_MS = 1000;
const NO_FRAME_MS = 5000;
const PENDING_MS = 20_000; // long: the permission prompt may be open

export interface CameraWait {
  pending: boolean; // getUserMedia has not answered yet
  waitedMs: number; // since the request or, later, since the stream or its last frame
  restarted: boolean;
}

export function cameraAction({ pending, waitedMs, restarted }: CameraWait): 'none' | 'restart' | 'message' {
  if (pending) return waitedMs < PENDING_MS ? 'none' : 'message';
  if (waitedMs < NO_FRAME_MS) return 'none';
  return restarted ? 'message' : 'restart';
}

function errorText(e: unknown): string {
  const name = (e as DOMException).name;
  if (name === 'NotAllowedError') return 'Kamerazugriff verweigert. Bitte Zugriff im Browser erlauben.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Keine Kamera gefunden.';
  return `Kamera konnte nicht gestartet werden: ${(e as Error).message}`;
}

/** The camera stream in the video element; iOS sometimes delivers no picture, so it watches for frames. */
export class Camera {
  private request = 0;
  private pending = false;
  private waitingSince?: number; // undefined: nothing to watch
  private restarted = false;
  private error = '';
  private frameRequest = 0;

  constructor(
    private video: HTMLVideoElement,
    private showError: (text: string, replaces: string) => void,
    private showBroken: (broken: boolean) => void,
  ) {
    if (!('requestVideoFrameCallback' in video)) return;
    setInterval(() => this.check(), CHECK_MS);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.waitingSince !== undefined) this.waitingSince = performance.now();
    });
  }

  /** Stops the current stream and requests a new one; errors are shown, not thrown. */
  async start(): Promise<void> {
    const request = ++this.request;
    (this.video.srcObject as MediaStream | null)?.getTracks().forEach((track) => track.stop());
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia)
      return this.fail('Kamera nicht verfügbar: Die Seite muss über HTTPS geöffnet werden.');
    this.pending = true;
    this.waitingSince = performance.now();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      if (request !== this.request) return stream.getTracks().forEach((track) => track.stop());
      this.pending = false;
      this.waitingSince = performance.now();
      this.video.srcObject = stream;
      this.watchFrames();
      // not awaited: a hanging or refused play shows up as missing frames
      this.video.play().catch(() => {});
      this.setError('');
    } catch (e) {
      if (request === this.request) this.fail(errorText(e));
    }
  }

  /** The user's restart; it does not earn another automatic one. */
  retry(): void {
    this.showBroken(false);
    this.restarted = true;
    void this.start();
  }

  private fail(text: string): void {
    this.pending = false;
    this.waitingSince = undefined;
    this.showBroken(false);
    this.setError(text);
  }

  private setError(text: string): void {
    if (text || this.error) this.showError(text, this.error);
    this.error = text;
  }

  private watchFrames(): void {
    if (!('requestVideoFrameCallback' in this.video)) return;
    this.video.cancelVideoFrameCallback(this.frameRequest);
    this.frameRequest = this.video.requestVideoFrameCallback(() => {
      this.waitingSince = performance.now();
      this.restarted = false;
      this.showBroken(false);
      this.watchFrames();
    });
  }

  private check(): void {
    if (document.visibilityState !== 'visible' || this.waitingSince === undefined) return;
    const waitedMs = performance.now() - this.waitingSince;
    const action = cameraAction({ pending: this.pending, waitedMs, restarted: this.restarted });
    if (action === 'message') this.showBroken(true);
    if (action === 'restart') {
      this.restarted = true;
      void this.start();
    }
  }
}
