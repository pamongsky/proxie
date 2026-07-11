/**
 * Activity Context
 * 
 * Global state for activity detection.
 * Used to pause/resume auto-type across all components.
 * 
 * Usage:
 *   // In parent component (wrap app)
 *   <ActivityProvider>
 *     <App />
 *   </ActivityProvider>
 *   
 *   // In child component
 *   const { isUserActive, pauseQueue, resumeQueue } = useActivity();
 */

'use client';

import React, { createContext, useContext, useState, useCallback } from 'react';
import { useActivityDetector } from '@/hooks/useActivityDetector';

interface ActivityContextValue {
  /**
   * True = user is active (scrolling/typing/moving mouse)
   * False = user is idle (2+ seconds no activity)
   */
  isUserActive: boolean;

  /**
   * True = auto-type is paused
   * False = auto-type can run
   */
  isPaused: boolean;

  /**
   * Pause the auto-type queue.
   */
  pauseQueue: () => void;

  /**
   * Resume the auto-type queue.
   */
  resumeQueue: () => void;

  /**
   * Manual control: force pause (for UI buttons, etc.)
   */
  forcePause: () => void;

  /**
   * Manual control: force resume (for UI buttons, etc.)
   */
  forceResume: () => void;

  /**
   * Last activity info (for debugging).
   */
  lastActivity: { type: string; timestamp: number } | null;
}

const ActivityContext = createContext<ActivityContextValue | undefined>(undefined);

interface ActivityProviderProps {
  children: React.ReactNode;
  
  /**
   * Enable/disable activity detection.
   * Default: true
   */
  enabled?: boolean;

  /**
   * Idle timeout (ms).
   * Default: 2000 (2 seconds)
   */
  idleTimeout?: number;

  /**
   * Debug mode.
   * Default: false
   */
  debug?: boolean;
}

export function ActivityProvider({
  children,
  enabled = true,
  idleTimeout = 2000,
  debug = false,
}: ActivityProviderProps) {
  // Manual pause state (for UI controls)
  const [manuallyPaused, setManuallyPaused] = useState(false);

  /**
   * Activity detector hook.
   */
  const { isUserActive, lastActivity, resetIdleTimer } = useActivityDetector({
    idleTimeout,
    enabled: enabled && !manuallyPaused, // Disable if manually paused
    debug,
    onUserActive: () => {
      if (debug) {
        console.log('[ActivityContext] User active → Pause auto-type');
      }
    },
    onUserIdle: () => {
      if (debug) {
        console.log('[ActivityContext] User idle → Resume auto-type');
      }
    },
  });

  /**
   * isPaused = true when:
   * 1. User is actively doing something (scroll/mouse/keyboard)
   * 2. OR manually paused via UI
   */
  const isPaused = isUserActive || manuallyPaused;

  /**
   * Pause auto-type queue.
   */
  const pauseQueue = useCallback(() => {
    if (debug) {
      console.log('[ActivityContext] Queue paused');
    }
    // Pausing is automatic via isUserActive
    // This is just for explicit control if needed
  }, [debug]);

  /**
   * Resume auto-type queue.
   */
  const resumeQueue = useCallback(() => {
    if (debug) {
      console.log('[ActivityContext] Queue resumed');
    }
    // Resuming is automatic when user becomes idle
    // This is just for explicit control if needed
  }, [debug]);

  /**
   * Manual pause (from UI button).
   */
  const forcePause = useCallback(() => {
    setManuallyPaused(true);
    if (debug) {
      console.log('[ActivityContext] Manually paused');
    }
  }, [debug]);

  /**
   * Manual resume (from UI button).
   */
  const forceResume = useCallback(() => {
    setManuallyPaused(false);
    resetIdleTimer();
    if (debug) {
      console.log('[ActivityContext] Manually resumed');
    }
  }, [debug, resetIdleTimer]);

  const value: ActivityContextValue = {
    isUserActive,
    isPaused,
    pauseQueue,
    resumeQueue,
    forcePause,
    forceResume,
    lastActivity,
  };

  return (
    <ActivityContext.Provider value={value}>
      {children}
    </ActivityContext.Provider>
  );
}

/**
 * Hook to access activity context.
 */
export function useActivity(): ActivityContextValue {
  const context = useContext(ActivityContext);

  if (!context) {
    throw new Error('useActivity must be used within ActivityProvider');
  }

  return context;
}
