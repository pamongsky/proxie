/**
 * Activity Debug Component
 * Shows activity status in ALL pages (for debugging).
 * 
 * Add this to any page to verify ActivityProvider is working.
 */

'use client';

import { useActivity } from '@/context/ActivityContext';

export function ActivityDebug() {
  try {
    const { isUserActive, isPaused, lastActivity } = useActivity();

    return (
      <div className="fixed top-4 right-4 bg-black/80 text-white p-3 rounded-lg text-xs font-mono z-50">
        <div className="font-bold mb-1">Activity Debug</div>
        <div>Active: {isUserActive ? '🟡 Yes' : '🟢 No'}</div>
        <div>Paused: {isPaused ? '🔴 Yes' : '🟢 No'}</div>
        {lastActivity && (
          <div className="mt-1 text-gray-300">
            Last: {lastActivity.type}
          </div>
        )}
      </div>
    );
  } catch (error) {
    // ActivityProvider not found
    return (
      <div className="fixed top-4 right-4 bg-red-600 text-white p-3 rounded-lg text-xs font-mono z-50">
        <div className="font-bold">⚠️ ActivityProvider Missing!</div>
        <div>Activity detection NOT working</div>
      </div>
    );
  }
}
