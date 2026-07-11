/**
 * useActivityDetector Hook
 * 
 * Combines activity monitoring + idle timer.
 * Returns: isUserActive (true = pause auto-type, false = resume)
 * 
 * Usage:
 *   const { isUserActive } = useActivityDetector();
 *   
 *   if (isUserActive) {
 *     // Pause auto-type
 *   } else {
 *     // Resume auto-type
 *   }
 */

import { useState, useEffect, useCallback } from 'react';
import { activityMonitor } from '@/services/activityMonitor';
import { useIdleTimer } from './useIdleTimer';

interface UseActivityDetectorOptions {
  /**
   * Idle timeout in milliseconds.
   * User is considered idle after this time of no activity.
   * Default: 2000 (2 seconds)
   */
  idleTimeout?: number;

  /**
   * Enable/disable activity detection.
   * Default: true
   */
  enabled?: boolean;

  /**
   * Callback when user becomes active.
   */
  onUserActive?: () => void;

  /**
   * Callback when user becomes idle.
   */
  onUserIdle?: () => void;

  /**
   * Debug mode: log all activity events.
   * Default: false
   */
  debug?: boolean;
}

export function useActivityDetector(options: UseActivityDetectorOptions = {}) {
  const {
    idleTimeout = 2000, // 2 seconds
    enabled = true,
    onUserActive,
    onUserIdle,
    debug = false,
  } = options;

  // isUserActive = true → User is doing something → PAUSE auto-type
  // isUserActive = false → User is idle (2s no activity) → RESUME auto-type
  const [isUserActive, setIsUserActive] = useState(false);

  // Last activity info (for debugging)
  const [lastActivity, setLastActivity] = useState<{
    type: string;
    timestamp: number;
  } | null>(null);

  /**
   * Handle idle timeout (2 seconds no activity).
   */
  const handleIdle = useCallback(() => {
    if (!enabled) return;

    setIsUserActive(false);
    onUserIdle?.();

    if (debug) {
      console.log('[ActivityDetector] User is IDLE (resume auto-type)');
    }
  }, [enabled, debug, onUserIdle]);

  /**
   * Handle user back to active (after idle).
   */
  const handleActive = useCallback(() => {
    if (!enabled) return;

    setIsUserActive(true);
    onUserActive?.();

    if (debug) {
      console.log('[ActivityDetector] User is ACTIVE again');
    }
  }, [enabled, debug, onUserActive]);

  /**
   * Idle timer (2 seconds).
   * MUST be defined BEFORE handleActivity!
   */
  const { isIdle, resetTimer } = useIdleTimer({
    timeout: idleTimeout,
    onIdle: handleIdle,
    onActive: handleActive,
    enabled,
  });

  /**
   * Handle activity detected.
   */
  const handleActivity = useCallback(
    (event: { type: string; timestamp: number }) => {
      if (!enabled) return;

      if (debug) {
        console.log('[ActivityDetector] Activity detected:', event.type);
      }

      // Update last activity
      setLastActivity(event);

      // Set user as active
      if (!isUserActive) {
        setIsUserActive(true);
        onUserActive?.();

        if (debug) {
          console.log('[ActivityDetector] User is ACTIVE (pause auto-type)');
        }
      }

      // Reset idle timer
      resetTimer();
    },
    [enabled, debug, isUserActive, onUserActive, resetTimer] // ← Added resetTimer to dependencies!
  );

  /**
   * Start/stop activity monitoring.
   */
  useEffect(() => {
    if (!enabled) {
      activityMonitor.stop();
      setIsUserActive(false);
      return;
    }

    // Start monitoring
    activityMonitor.start(handleActivity);

    // Cleanup on unmount
    return () => {
      activityMonitor.stop();
    };
  }, [enabled, handleActivity]);

  return {
    /**
     * True = user is active (scroll/mouse/keyboard)
     * False = user is idle (no activity for 2+ seconds)
     */
    isUserActive,

    /**
     * Last detected activity (for debugging).
     */
    lastActivity,

    /**
     * Manually reset the idle timer.
     * Useful if you want to extend "active" state.
     */
    resetIdleTimer: resetTimer,
  };
}
