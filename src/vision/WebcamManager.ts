export type WebcamStatus =
  | 'idle'
  | 'requesting'
  | 'active'
  | 'permission_denied'
  | 'not_found'
  | 'in_use'
  | 'disconnected'
  | 'error';

export interface WebcamState {
  status: WebcamStatus;
  errorMessage: string | null;
  deviceLabel: string;
  resolution: { width: number; height: number };
  fpsEstimate: number;
}

export class WebcamManager {
  private videoEl: HTMLVideoElement;
  private stream: MediaStream | null = null;
  private state: WebcamState = {
    status: 'idle',
    errorMessage: null,
    deviceLabel: 'Not Connected',
    resolution: { width: 0, height: 0 },
    fpsEstimate: 0,
  };
  private listeners = new Set<(state: WebcamState) => void>();
  private availableDevices: MediaDeviceInfo[] = [];
  private selectedDeviceId: string | undefined;

  constructor() {
    this.videoEl = document.createElement('video');
    this.videoEl.playsInline = true;
    this.videoEl.muted = true;
    this.videoEl.autoplay = true;
    this.videoEl.style.display = 'none';
    document.body.appendChild(this.videoEl);

    if (navigator.mediaDevices && 'ondevicechange' in navigator.mediaDevices) {
      navigator.mediaDevices.addEventListener('devicechange', () => {
        void this.refreshDevices();
      });
    }
  }

  subscribe(cb: (state: WebcamState) => void): () => void {
    this.listeners.add(cb);
    cb(this.getState());
    return () => this.listeners.delete(cb);
  }

  private emit(): void {
    const snapshot = this.getState();
    this.listeners.forEach((cb) => cb(snapshot));
  }

  getState(): WebcamState {
    return { ...this.state, resolution: { ...this.state.resolution } };
  }

  getVideoElement(): HTMLVideoElement {
    return this.videoEl;
  }

  isActive(): boolean {
    return (
      this.state.status === 'active' &&
      this.stream !== null &&
      this.videoEl.readyState >= 2 &&
      !this.videoEl.paused
    );
  }

  getAvailableDevices(): MediaDeviceInfo[] {
    return [...this.availableDevices];
  }

  async refreshDevices(): Promise<MediaDeviceInfo[]> {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      this.availableDevices = devices.filter((d) => d.kind === 'videoinput');
      return this.getAvailableDevices();
    } catch {
      return [];
    }
  }

  async startCamera(deviceId?: string): Promise<boolean> {
    if (!navigator.mediaDevices?.getUserMedia) {
      this.state = {
        ...this.state,
        status: 'error',
        errorMessage:
          'Webcam API (navigator.mediaDevices.getUserMedia) is unavailable in this browser or context. Use HTTPS or localhost.',
      };
      this.emit();
      return false;
    }

    this.stopCamera(false);
    this.selectedDeviceId = deviceId ?? this.selectedDeviceId;
    this.state = {
      ...this.state,
      status: 'requesting',
      errorMessage: null,
    };
    this.emit();

    const videoConstraints: MediaTrackConstraints = {
      width: { ideal: 640 },
      height: { ideal: 480 },
      frameRate: { ideal: 30, max: 60 },
      facingMode: 'user',
    };
    if (this.selectedDeviceId) {
      videoConstraints.deviceId = { exact: this.selectedDeviceId };
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraints,
        audio: false,
      });

      this.stream = stream;
      this.videoEl.srcObject = stream;

      const track = stream.getVideoTracks()[0];
      if (track) {
        track.addEventListener('ended', () => {
          this.handleTrackEnded();
        });
      }

      await this.videoEl.play();
      await this.waitForVideoDimensions();
      await this.refreshDevices();

      const settings = track?.getSettings();
      this.state = {
        status: 'active',
        errorMessage: null,
        deviceLabel: track?.label || 'Webcam Active',
        resolution: {
          width: this.videoEl.videoWidth || settings?.width || 640,
          height: this.videoEl.videoHeight || settings?.height || 480,
        },
        fpsEstimate: settings?.frameRate ? Math.round(settings.frameRate) : 30,
      };
      this.emit();
      return true;
    } catch (err) {
      this.classifyError(err);
      return false;
    }
  }

  private waitForVideoDimensions(): Promise<void> {
    return new Promise((resolve) => {
      if (this.videoEl.videoWidth > 0 && this.videoEl.readyState >= 2) {
        resolve();
        return;
      }
      const onLoaded = () => {
        cleanup();
        resolve();
      };
      const timer = window.setTimeout(() => {
        cleanup();
        resolve();
      }, 2500);
      const cleanup = () => {
        window.clearTimeout(timer);
        this.videoEl.removeEventListener('loadeddata', onLoaded);
      };
      this.videoEl.addEventListener('loadeddata', onLoaded);
    });
  }

  private handleTrackEnded(): void {
    if (this.state.status === 'active') {
      this.stopCamera(false);
      this.state = {
        status: 'disconnected',
        errorMessage: 'Webcam disconnected. Reconnect your camera and click Enable Camera.',
        deviceLabel: 'Disconnected',
        resolution: { width: 0, height: 0 },
        fpsEstimate: 0,
      };
      this.emit();
    }
  }

  private classifyError(err: unknown): void {
    const domErr = err as DOMException | undefined;
    const name = domErr?.name ?? '';
    let status: WebcamStatus = 'error';
    let message = 'Could not access the webcam.';

    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      status = 'permission_denied';
      message =
        'Camera permission was denied. Click the camera/lock icon in your browser address bar, allow Camera access, and click Retry.';
    } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      status = 'not_found';
      message = 'No webcam device was found on this computer. Connect a USB or built-in webcam.';
    } else if (name === 'NotReadableError' || name === 'TrackStartError') {
      status = 'in_use';
      message =
        'Your webcam appears to be in use by another application (e.g., Zoom, Teams, OBS). Close it and try again.';
    } else if (name === 'OverconstrainedError') {
      this.selectedDeviceId = undefined;
      status = 'error';
      message = 'Selected camera settings were unsupported. Try again with the default camera.';
    } else if (domErr?.message) {
      message = domErr.message;
    }

    this.state = {
      status,
      errorMessage: message,
      deviceLabel: 'Unavailable',
      resolution: { width: 0, height: 0 },
      fpsEstimate: 0,
    };
    this.emit();
  }

  stopCamera(emitIdle = true): void {
    if (this.stream) {
      this.stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      this.stream = null;
    }
    this.videoEl.srcObject = null;
    if (emitIdle) {
      this.state = {
        status: 'idle',
        errorMessage: null,
        deviceLabel: 'Camera Off',
        resolution: { width: 0, height: 0 },
        fpsEstimate: 0,
      };
      this.emit();
    }
  }

  destroy(): void {
    this.stopCamera(false);
    this.videoEl.remove();
  }
}
