import type { InputState } from '../types';

export class InputManager {
  private keys = new Set<string>();
  private touchLeft = false;
  private touchRight = false;
  private touchThrottle = false;
  private touchBrake = false;
  private steerSmooth = 0;

  private onToggleCamera: () => void;
  private onResetCar: () => void;

  constructor(callbacks: { onToggleCamera: () => void; onResetCar: () => void }) {
    this.onToggleCamera = callbacks.onToggleCamera;
    this.onResetCar = callbacks.onResetCar;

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
  };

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
    const isTouchCapable =
      'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const touchRoot = document.getElementById('touch-controls');
    if (touchRoot && isTouchCapable) {
      touchRoot.classList.add('visible');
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
  }

  public getInput(dt: number): InputState {
    const throttleKey =
      this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touchThrottle;
    const brakeKey =
      this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touchBrake;
    const leftKey =
      this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touchLeft;
    const rightKey =
      this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touchRight;

    const targetSteer = (leftKey ? 1 : 0) - (rightKey ? 1 : 0);
    // Smooth steering response so keyboard/touch taps feel natural and progressive
    const rate = targetSteer !== 0 ? 7.5 : 10.5;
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
  }
}
