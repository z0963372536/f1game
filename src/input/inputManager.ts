import type { InputState } from '../types';

export type SteerMode = 'gyro' | 'buttons';

export class InputManager {
  private keys = new Set<string>();
  private touchLeft = false;
  private touchRight = false;
  private touchThrottle = false;
  private touchBrake = false;
  private touchGyroBrake = false;
  private steerSmooth = 0;

  private isTouchCapable = false;
  private steerMode: SteerMode = 'buttons';
  private gyroSteer = 0;
  private gyroReady = false;
  private touchRoot: HTMLElement | null = null;

  private onToggleCamera: () => void;
  private onResetCar: () => void;
  private onToggleDrs?: () => void;
  private onToggleRacingLine?: () => void;

  constructor(callbacks: {
    onToggleCamera: () => void;
    onResetCar: () => void;
    onToggleDrs?: () => void;
    onToggleRacingLine?: () => void;
  }) {
    this.onToggleCamera = callbacks.onToggleCamera;
    this.onResetCar = callbacks.onResetCar;
    this.onToggleDrs = callbacks.onToggleDrs;
    this.onToggleRacingLine = callbacks.onToggleRacingLine;

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);

    this.setupTouchControls();
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    if (!e.repeat) {
      if (code === 'KeyC') this.onToggleCamera();
      if (code === 'KeyR') this.onResetCar();
      if (code === 'KeyE' || code === 'ShiftLeft' || code === 'ShiftRight') this.onToggleDrs?.();
      if (code === 'KeyL') this.onToggleRacingLine?.();
    }
    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleBlur = () => {
    this.keys.clear();
    this.touchLeft = false;
    this.touchRight = false;
    this.touchThrottle = false;
    this.touchBrake = false;
    this.touchGyroBrake = false;
  };

  private handleDeviceOrientation = (e: DeviceOrientationEvent) => {
    if (e.beta === null) return;
    const angle =
      window.screen.orientation?.angle ??
      ((window as unknown as { orientation?: number }).orientation ?? 90);

    // In landscape: beta tilts left/right like a steering wheel
    const tiltSign = angle === 270 || angle === -90 ? 1 : -1;
    const rawTilt = e.beta * tiltSign;

    // 4 degree deadzone for straight-line stability, 38 degree full-lock with gentle progressive curve
    const deadzone = 4.0;
    const maxTilt = 38.0;
    const absTilt = Math.abs(rawTilt);
    if (absTilt <= deadzone) {
      this.gyroSteer = 0;
    } else {
      const norm = Math.min(1, (absTilt - deadzone) / (maxTilt - deadzone));
      this.gyroSteer = Math.sign(rawTilt) * Math.pow(norm, 1.45) * 0.78;
    }
  };

  public async requestGyroPermission(): Promise<boolean> {
    if (!this.isTouchCapable) return false;

    const DevOrient = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };

    if (DevOrient && typeof DevOrient.requestPermission === 'function') {
      try {
        const res = await DevOrient.requestPermission();
        if (res !== 'granted') {
          this.setSteerMode('buttons');
          return false;
        }
      } catch {
        this.setSteerMode('buttons');
        return false;
      }
    }

    if (!this.gyroReady) {
      window.addEventListener('deviceorientation', this.handleDeviceOrientation);
      this.gyroReady = true;
    }
    return true;
  }

  public getSteerMode(): SteerMode {
    return this.steerMode;
  }

  public setSteerMode(mode: SteerMode) {
    this.steerMode = mode;
    if (this.touchRoot) {
      this.touchRoot.classList.toggle('gyro-mode', mode === 'gyro');
    }
  }

  private bindTouchButton(
    el: HTMLElement | null,
    onChange: (pressed: boolean) => void
  ) {
    if (!el) return;
    const activePointers = new Set<number>();

    const update = (pressed: boolean) => {
      el.classList.toggle('active', pressed);
      onChange(pressed);
    };

    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      activePointers.add(e.pointerId);
      el.setPointerCapture(e.pointerId);
      update(true);
    });

    const release = (e: PointerEvent) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size === 0) {
        update(false);
      }
    };

    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('lostpointercapture', release);
  }

  private setupTouchControls() {
    this.isTouchCapable =
      'ontouchstart' in window || navigator.maxTouchPoints > 0;
    this.touchRoot = document.getElementById('touch-controls');
    if (this.touchRoot && this.isTouchCapable) {
      this.touchRoot.classList.add('visible');
      this.setSteerMode('gyro');
    }

    this.bindTouchButton(document.getElementById('touch-left-btn'), (p) => {
      this.touchLeft = p;
    });
    this.bindTouchButton(document.getElementById('touch-right-btn'), (p) => {
      this.touchRight = p;
    });
    this.bindTouchButton(document.getElementById('touch-throttle-btn'), (p) => {
      this.touchThrottle = p;
    });
    this.bindTouchButton(document.getElementById('touch-brake-btn'), (p) => {
      this.touchBrake = p;
    });
    this.bindTouchButton(document.getElementById('touch-gyro-brake-btn'), (p) => {
      this.touchGyroBrake = p;
    });

    const drsBtn = document.getElementById('touch-drs-btn');
    if (drsBtn) {
      drsBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.onToggleDrs?.();
      });
    }
  }

  public getInput(dt: number): InputState {
    const throttleKey =
      this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touchThrottle;
    const brakeKey =
      this.keys.has('KeyS') ||
      this.keys.has('ArrowDown') ||
      this.touchBrake ||
      this.touchGyroBrake;
    const kbLeft = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const kbRight = this.keys.has('KeyD') || this.keys.has('ArrowRight');
    const kbSteer = (kbLeft ? 1 : 0) - (kbRight ? 1 : 0);
    const touchBtnSteer = ((this.touchLeft ? 1 : 0) - (this.touchRight ? 1 : 0)) * 0.72;

    const targetSteer =
      kbSteer !== 0
        ? kbSteer
        : touchBtnSteer !== 0
          ? touchBtnSteer
          : this.isTouchCapable && this.steerMode === 'gyro'
            ? this.gyroSteer
            : 0;

    // Smoother, less twitchy ramp rate for mobile touch/gyro while keeping desktop crisp
    const isMobileSteer = kbSteer === 0 && this.isTouchCapable;
    const rate = targetSteer !== 0 ? (isMobileSteer ? 5.6 : 9.5) : 11.5;
    const alpha = Math.min(1, rate * dt);
    this.steerSmooth += (targetSteer - this.steerSmooth) * alpha;
    if (Math.abs(this.steerSmooth) < 0.005 && targetSteer === 0) {
      this.steerSmooth = 0;
    }

    return {
      throttle: throttleKey ? 1 : 0,
      brake: brakeKey ? 1 : 0,
      steer: this.steerSmooth,
      drs: false
    };
  }

  public dispose() {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    if (this.gyroReady) {
      window.removeEventListener('deviceorientation', this.handleDeviceOrientation);
    }
  }
}
