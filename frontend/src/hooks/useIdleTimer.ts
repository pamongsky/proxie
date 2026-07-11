/**
 * useIdleTimer Hook
 * 
 * Detects when user is idle (no activity for X seconds).
 * Used to resume auto-type after user stops interacting.
 * 
 * Usage:
 *   const { isIdle, resetTimer } = useIdleTimer(2000); // 2 seconds
 */

import { useState, useEffect, useRef, useCallback } from 'react';

interface UseIdleTimerOptions {
  /**
   * Idle timeout in milliseconds.
   * Default: 2000 (2 seconds)
   */
  timeout?: number;

  /**
   * Callback when user becomes idle.
   */
  onIdle?: () => void;

  /**
   * Callback when user becomes active.
   */
  onActive?: () => void;

  /**
   * Enable/disable the timer.
   * Default: true
   */
  enabled?: boolean;
}

export function useIdleTimer(options: UseIdleTimerOptions = {}) {
  const {
    timeout = 2000, // 2 seconds default
    onIdle,
    onActive,
    enabled = true,
  } = options;

  const [isIdle, setIsIdle] = useState(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const wasIdleRef = useRef(false);

  /**
   * Reset the idle timer.
   * Call this whenever user activity is detected.
   */
  const resetTimer = useCallback(() => {
    if (!enabled) return;

    // Clear existing timer
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    // User is active now
    if (wasIdleRef.current) {
      setIsIdle(false);
      wasIdleRef.current = false;
      onActive?.();
    }

    // Start new timer
    timerRef.current = setTimeout(() => {
      setIsIdle(true);
      wasIdleRef.current = true;
      onIdle?.();
    }, timeout);
  }, [enabled, timeout, onIdle, onActive]);

  /**
   * Cleanup on unmount.
   */
  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  /**
   * Start timer on mount (if enabled).
   */
  useEffect(() => {
    if (enabled) {
      // Don't call resetTimer here - will cause infinite loop
      // Just start the timer directly
      timerRef.current = setTimeout(() => {
        setIsIdle(true);
        wasIdleRef.current = true;
        onIdle?.();
      }, timeout);
    } else {
      // Disabled: clear timer and set to active
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setIsIdle(false);
      wasIdleRef.current = false;
    }

    // Cleanup
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [enabled, timeout, onIdle]); // ← Removed resetTimer dependency!

  return {
    isIdle,
    resetTimer,
  };
}
