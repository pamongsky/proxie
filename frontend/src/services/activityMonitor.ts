/**
 * Activity Monitor Service
 * 
 * Detects user activity (scroll, mouse, keyboard) to pause/resume auto-type.
 * 
 * Usage:
 *   activityMonitor.start(onActivity)
 *   activityMonitor.stop()
 */

type ActivityType = 'scroll' | 'mouse' | 'keyboard' | 'click';

interface ActivityEvent {
  type: ActivityType;
  timestamp: number;
}

type ActivityCallback = (event: ActivityEvent) => void;

class ActivityMonitor {
  private callback: ActivityCallback | null = null;
  private isRunning = false;

  // Throttle to avoid too many callbacks
  private lastActivityTime = 0;
  private throttleMs = 100; // Max 1 callback per 100ms
  
  // Mouse-specific throttle (more aggressive to reduce noise)
  private lastMouseActivityTime = 0;
  private mouseThrottleMs = 500; // Max 1 mouse callback per 500ms
  
  // Mouse position tracking (to ignore tiny movements)
  private lastMouseX = 0;
  private lastMouseY = 0;
  private minMouseMovement = 20; // Minimum 20 pixels to count as movement

  /**
   * Start monitoring user activity.
   */
  start(callback: ActivityCallback): void {
    if (this.isRunning) {
      console.warn('[ActivityMonitor] Already running');
      return;
    }

    this.callback = callback;
    this.isRunning = true;

    // Add event listeners
    window.addEventListener('scroll', this.handleScroll, { passive: true });
    window.addEventListener('mousemove', this.handleMouseMove, { passive: true });
    window.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('wheel', this.handleWheel, { passive: true });
    
    // Detect when user switches to another window/app
    window.addEventListener('blur', this.handleWindowBlur);
    window.addEventListener('focus', this.handleWindowFocus);

    console.log('[ActivityMonitor] Started');
  }

  /**
   * Stop monitoring.
   */
  stop(): void {
    if (!this.isRunning) {
      return;
    }

    // Remove event listeners
    window.removeEventListener('scroll', this.handleScroll);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('wheel', this.handleWheel);
    window.removeEventListener('blur', this.handleWindowBlur);
    window.removeEventListener('focus', this.handleWindowFocus);

    this.callback = null;
    this.isRunning = false;

    console.log('[ActivityMonitor] Stopped');
  }

  /**
   * Check if monitoring is active.
   */
  isActive(): boolean {
    return this.isRunning;
  }

  /**
   * Trigger activity callback (with throttle).
   */
  private triggerActivity(type: ActivityType): void {
    if (!this.callback) return;

    const now = Date.now();

    // Throttle: ignore if too soon after last activity
    if (now - this.lastActivityTime < this.throttleMs) {
      return;
    }

    this.lastActivityTime = now;

    this.callback({
      type,
      timestamp: now,
    });
  }

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // Event Handlers
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  private handleScroll = (): void => {
    this.triggerActivity('scroll');
  };

  private handleMouseMove = (e: MouseEvent): void => {
    // Calculate distance moved
    const deltaX = Math.abs(e.clientX - this.lastMouseX);
    const deltaY = Math.abs(e.clientY - this.lastMouseY);
    const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
    
    // Ignore tiny movements (< 20 pixels)
    if (distance < this.minMouseMovement) {
      return;
    }
    
    // Update last position
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
    
    // More aggressive throttle for mouse to reduce noise
    const now = Date.now();
    if (now - this.lastMouseActivityTime < this.mouseThrottleMs) {
      return;
    }
    this.lastMouseActivityTime = now;
    this.triggerActivity('mouse');
  };

  private handleMouseDown = (): void => {
    this.triggerActivity('click');
  };

  private handleWheel = (): void => {
    // Treat wheel/trackpad as scroll
    this.triggerActivity('scroll');
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    // Ignore modifier keys alone
    if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) {
      return;
    }

    this.triggerActivity('keyboard');
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    // Also detect key release (for typing detection)
    if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) {
      return;
    }

    this.triggerActivity('keyboard');
  };

  private handleWindowBlur = (): void => {
    // User switched to another window/app (e.g., Kiro, Chrome)
    // Treat as activity (pause auto-type)
    console.log('[ActivityMonitor] Window blur - User switched to another app');
    this.triggerActivity('click'); // Use 'click' type for blur events
  };

  private handleWindowFocus = (): void => {
    // User returned to this window
    // This will NOT trigger activity (let idle timer decide)
    console.log('[ActivityMonitor] Window focus - User returned to app');
  };
}

// Singleton instance
export const activityMonitor = new ActivityMonitor();
