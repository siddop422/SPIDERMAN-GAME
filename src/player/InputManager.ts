export interface InputSnapshot {
  moveForward: number;
  moveRight: number;
  jumpHeld: boolean;
  jumpJustPressed: boolean;
  jumpJustReleased: boolean;
  sprintHeld: boolean;
  diveHeld: boolean;
  webHeld: boolean;
  webJustPressed: boolean;
  webJustReleased: boolean;
  zipJustPressed: boolean;
  trickJustPressed: boolean;
  meleeJustPressed: boolean;
  webShotJustPressed: boolean;
  dodgeJustPressed: boolean;
  dodgeForcedPressed: boolean;
  slamJustPressed: boolean;
  tornadoJustPressed: boolean;
  leftMouseJustPressed: boolean;
  lookDeltaX: number;
  lookDeltaY: number;
}

export interface InputShortcutHandlers {
  onPauseToggle: () => void;
  onMapToggle?: () => void;
  onLightingCycle?: () => void;
  onMuteToggle?: () => void;
  onControlsToggle?: () => void;
  onChallengesToggle?: () => void;
  onSuitCycle?: () => void;
  onRestart?: () => void;
}

export class InputManager {
  private heldKeys = new Set<string>();
  private justPressedKeys = new Set<string>();
  private justReleasedKeys = new Set<string>();
  private mouseSwingHeld = false;
  private mouseSwingJustPressed = false;
  private mouseSwingJustReleased = false;
  private mouseZipJustPressed = false;
  private leftMouseDownRaw = false;
  private leftMouseDownTime = 0;
  private leftMouseStartX = 0;
  private leftMouseStartY = 0;
  private leftMouseDragDist = 0;
  private leftMouseDragCanceled = false;
  private leftMouseFocusClick = false;
  private leftClickTapQueued = false;
  private dragLookActive = false;
  private rightMouseDownTime = 0;
  private rightMouseStartX = 0;
  private rightMouseStartY = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private accumLookX = 0;
  private accumLookY = 0;
  private targetElement: HTMLElement;
  private handlers: InputShortcutHandlers;

  constructor(targetElement: HTMLElement, handlers: InputShortcutHandlers) {
    this.targetElement = targetElement;
    this.handlers = handlers;

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.clearAllInputs);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    targetElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    targetElement.addEventListener('contextmenu', this.handleContextMenu);
  }

  private handleContextMenu = (e: MouseEvent) => {
    if (document.body.dataset.state === 'playing') {
      e.preventDefault();
    }
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) return;

    const state = document.body.dataset.state;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (state === 'playing' || state === 'paused') {
        e.preventDefault();
        this.handlers.onPauseToggle();
      }
      return;
    }

    if (e.code === 'Tab' && (state === 'playing' || state === 'paused')) {
      e.preventDefault();
      this.handlers.onMapToggle?.();
      return;
    }

    if (e.code === 'KeyL' && (state === 'playing' || state === 'title')) {
      this.handlers.onLightingCycle?.();
      return;
    }
    if (e.code === 'KeyM' && (state === 'playing' || state === 'paused')) {
      this.handlers.onMuteToggle?.();
      return;
    }
    if (e.code === 'KeyH' && state === 'playing') {
      this.handlers.onControlsToggle?.();
      return;
    }
    if (e.code === 'KeyC' && (state === 'playing' || state === 'title')) {
      this.handlers.onChallengesToggle?.();
      return;
    }
    if (e.code === 'KeyV' && (state === 'playing' || state === 'title')) {
      this.handlers.onSuitCycle?.();
      return;
    }
    if (e.code === 'KeyR' && state === 'playing') {
      this.handlers.onRestart?.();
      return;
    }

    if (
      e.code === 'Space' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === 'AltLeft'
    ) {
      if (state === 'playing') {
        e.preventDefault();
      }
    }

    if (!this.heldKeys.has(e.code)) {
      this.justPressedKeys.add(e.code);
    }
    this.heldKeys.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    if (this.heldKeys.has(e.code)) {
      this.justReleasedKeys.add(e.code);
    }
    this.heldKeys.delete(e.code);
  };

  private handlePointerDown = (e: PointerEvent) => {
    if (document.body.dataset.state !== 'playing') return;

    const wasLocked = document.pointerLockElement === this.targetElement;
    if (!wasLocked && this.targetElement.requestPointerLock) {
      try {
        const res = this.targetElement.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      } catch {
        // Ignore if pointer lock is blocked in headless/sandboxed environments
      }
    }

    if (e.button === 0) {
      this.leftMouseDownRaw = true;
      this.leftMouseDownTime = performance.now();
      this.leftMouseStartX = e.clientX;
      this.leftMouseStartY = e.clientY;
      this.leftMouseDragDist = 0;
      this.leftMouseDragCanceled = false;
      this.leftMouseFocusClick = !wasLocked;
      this.leftClickTapQueued = wasLocked;
      this.dragLookActive = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    } else if (e.button === 2) {
      if (wasLocked) {
        this.mouseZipJustPressed = true;
      } else {
        this.rightMouseDownTime = performance.now();
        this.rightMouseStartX = e.clientX;
        this.rightMouseStartY = e.clientY;
      }
      this.dragLookActive = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (document.body.dataset.state !== 'playing') return;

    if (document.pointerLockElement === this.targetElement) {
      this.accumLookX += e.movementX;
      this.accumLookY += e.movementY;
      if (this.leftMouseDownRaw && !this.mouseSwingHeld) {
        this.leftMouseDragDist += Math.hypot(e.movementX, e.movementY);
        if (this.leftMouseDragDist > 8) {
          this.leftMouseDragCanceled = true;
        }
      }
      return;
    }

    if (!this.dragLookActive) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.accumLookX += dx;
    this.accumLookY += dy;

    if (
      this.leftMouseDownRaw &&
      !this.mouseSwingHeld &&
      Math.hypot(e.clientX - this.leftMouseStartX, e.clientY - this.leftMouseStartY) > 9
    ) {
      // Unlocked mouse drag is camera look, not a web-swing trigger
      this.leftMouseDragCanceled = true;
    }
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (e.button === 0) {
      this.leftMouseDownRaw = false;
      if (this.mouseSwingHeld) {
        this.mouseSwingHeld = false;
        this.mouseSwingJustReleased = true;
      }
      this.leftMouseDragCanceled = false;
      this.leftMouseFocusClick = false;
    }
    if (e.button === 2 && this.rightMouseDownTime > 0) {
      const heldMs = performance.now() - this.rightMouseDownTime;
      const moveDist = Math.hypot(
        e.clientX - this.rightMouseStartX,
        e.clientY - this.rightMouseStartY,
      );
      if (heldMs < 200 && moveDist < 6) {
        this.mouseZipJustPressed = true;
      }
      this.rightMouseDownTime = 0;
    }
    if (e.button === 0 || e.button === 2) {
      this.dragLookActive = false;
    }
  };

  private handleVisibilityChange = () => {
    if (document.hidden) {
      this.clearAllInputs();
    }
  };

  public clearAllInputs = () => {
    this.heldKeys.clear();
    this.justPressedKeys.clear();
    this.justReleasedKeys.clear();
    this.mouseSwingHeld = false;
    this.mouseSwingJustPressed = false;
    this.mouseSwingJustReleased = false;
    this.mouseZipJustPressed = false;
    this.leftMouseDownRaw = false;
    this.leftMouseDragDist = 0;
    this.leftMouseDragCanceled = false;
    this.leftMouseFocusClick = false;
    this.leftClickTapQueued = false;
    this.dragLookActive = false;
    this.rightMouseDownTime = 0;
    this.accumLookX = 0;
    this.accumLookY = 0;
  };

  public consumeLookDelta(): { lookDeltaX: number; lookDeltaY: number } {
    const res = { lookDeltaX: this.accumLookX, lookDeltaY: this.accumLookY };
    this.accumLookX = 0;
    this.accumLookY = 0;
    return res;
  }

  public getArrowCameraLook(): { yawInput: number; pitchInput: number } {
    const yawInput =
      (this.heldKeys.has('ArrowLeft') ? 1 : 0) - (this.heldKeys.has('ArrowRight') ? 1 : 0);
    const pitchInput =
      (this.heldKeys.has('ArrowDown') ? 1 : 0) - (this.heldKeys.has('ArrowUp') ? 1 : 0);
    return { yawInput, pitchInput };
  }

  public peekHeldSnapshot(): InputSnapshot {
    const forward =
      (this.heldKeys.has('KeyW') ? 1 : 0) - (this.heldKeys.has('KeyS') ? 1 : 0);
    const right =
      (this.heldKeys.has('KeyD') ? 1 : 0) - (this.heldKeys.has('KeyA') ? 1 : 0);

    const sprintHeld = this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight');
    const diveHeld = sprintHeld || this.heldKeys.has('ControlLeft');

    return {
      moveForward: forward,
      moveRight: right,
      jumpHeld: this.heldKeys.has('Space'),
      jumpJustPressed: false,
      jumpJustReleased: false,
      sprintHeld,
      diveHeld,
      webHeld: this.heldKeys.has('KeyE') || this.mouseSwingHeld,
      webJustPressed: false,
      webJustReleased: false,
      zipJustPressed: false,
      trickJustPressed: false,
      meleeJustPressed: false,
      webShotJustPressed: false,
      dodgeJustPressed: false,
      dodgeForcedPressed: false,
      slamJustPressed: false,
      tornadoJustPressed: false,
      leftMouseJustPressed: false,
      lookDeltaX: 0,
      lookDeltaY: 0,
    };
  }

  public consumeSnapshot(isAirborne = false): InputSnapshot {
    // Promote deliberate Left-Click hold (or instant airborne Left-Click) into mouse swing
    if (this.leftMouseDownRaw && !this.mouseSwingHeld && !this.leftMouseDragCanceled) {
      const heldMs = performance.now() - this.leftMouseDownTime;
      const readyFromAir = isAirborne && !this.leftMouseFocusClick && heldMs >= 16;
      const readyFromHold = heldMs >= (this.leftMouseFocusClick ? 280 : 240);
      if (readyFromAir || readyFromHold) {
        this.mouseSwingHeld = true;
        this.mouseSwingJustPressed = true;
      }
    }

    const forward =
      (this.heldKeys.has('KeyW') ? 1 : 0) - (this.heldKeys.has('KeyS') ? 1 : 0);
    const right =
      (this.heldKeys.has('KeyD') ? 1 : 0) - (this.heldKeys.has('KeyA') ? 1 : 0);

    const keyWebHeld = this.heldKeys.has('KeyE');
    const keyWebJustPressed = this.justPressedKeys.has('KeyE');
    const keyWebJustReleased = this.justReleasedKeys.has('KeyE');

    const sprintHeld = this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight');
    const diveHeld = sprintHeld || this.heldKeys.has('ControlLeft');

    const snap: InputSnapshot = {
      moveForward: forward,
      moveRight: right,
      jumpHeld: this.heldKeys.has('Space'),
      jumpJustPressed: this.justPressedKeys.has('Space'),
      jumpJustReleased: this.justReleasedKeys.has('Space'),
      sprintHeld,
      diveHeld,
      webHeld: keyWebHeld || this.mouseSwingHeld,
      webJustPressed: keyWebJustPressed || this.mouseSwingJustPressed,
      webJustReleased: keyWebJustReleased || this.mouseSwingJustReleased,
      zipJustPressed: this.justPressedKeys.has('KeyF') || this.mouseZipJustPressed,
      trickJustPressed: this.justPressedKeys.has('KeyQ'),
      meleeJustPressed: this.justPressedKeys.has('KeyJ') || this.justPressedKeys.has('KeyZ'),
      webShotJustPressed: this.justPressedKeys.has('KeyK') || this.justPressedKeys.has('KeyX'),
      dodgeJustPressed:
        this.justPressedKeys.has('ShiftLeft') ||
        this.justPressedKeys.has('ShiftRight') ||
        this.justPressedKeys.has('AltLeft') ||
        this.justPressedKeys.has('KeyB'),
      dodgeForcedPressed: this.justPressedKeys.has('AltLeft') || this.justPressedKeys.has('KeyB'),
      slamJustPressed: this.justPressedKeys.has('KeyG') || this.justPressedKeys.has('ControlLeft'),
      tornadoJustPressed: this.justPressedKeys.has('KeyT'),
      leftMouseJustPressed: this.leftClickTapQueued,
      lookDeltaX: 0,
      lookDeltaY: 0,
    };

    this.justPressedKeys.clear();
    this.justReleasedKeys.clear();
    this.mouseSwingJustPressed = false;
    this.mouseSwingJustReleased = false;
    this.mouseZipJustPressed = false;
    this.leftClickTapQueued = false;

    return snap;
  }

  public dispose() {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.clearAllInputs);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.targetElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.targetElement.removeEventListener('contextmenu', this.handleContextMenu);
  }
}
