/**
 * Activity Detector Test Component
 * 
 * Visual test for activity detection system.
 * Shows real-time status of user activity.
 */

'use client';

import React, { useState, useEffect } from 'react';
import { useActivity } from '@/context/ActivityContext';

export default function ActivityDetectorTest() {
  const {
    isUserActive,
    isPaused,
    lastActivity,
    forcePause,
    forceResume,
  } = useActivity();

  // Activity log (last 10 events)
  const [activityLog, setActivityLog] = useState<string[]>([]);

  // Update log when activity changes
  useEffect(() => {
    if (!lastActivity) return;

    const timestamp = new Date(lastActivity.timestamp).toLocaleTimeString();
    const logEntry = `${timestamp} - ${lastActivity.type}`;

    setActivityLog((prev) => [logEntry, ...prev.slice(0, 9)]);
  }, [lastActivity]);

  return (
    <div className="fixed bottom-4 right-4 bg-white border border-gray-300 rounded-lg shadow-xl p-4 w-80 z-50">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-bold text-gray-900">Activity Detector</h3>
        
        {/* Status indicator */}
        <div className="flex items-center gap-2">
          <div
            className={`w-3 h-3 rounded-full ${
              isUserActive ? 'bg-yellow-500' : 'bg-green-500'
            }`}
          />
          <span className="text-sm font-medium">
            {isUserActive ? 'ACTIVE' : 'IDLE'}
          </span>
        </div>
      </div>

      {/* Status Cards */}
      <div className="grid grid-cols-2 gap-2 mb-3">
        <div className="bg-gray-50 p-2 rounded">
          <div className="text-xs text-gray-500">User Active</div>
          <div className="text-lg font-bold">
            {isUserActive ? '✅ Yes' : '❌ No'}
          </div>
        </div>

        <div className="bg-gray-50 p-2 rounded">
          <div className="text-xs text-gray-500">Queue Paused</div>
          <div className="text-lg font-bold">
            {isPaused ? '⏸️ Yes' : '▶️ No'}
          </div>
        </div>
      </div>

      {/* Auto-Type Status */}
      <div className="mb-3 p-2 rounded bg-gradient-to-r from-blue-50 to-purple-50 border border-blue-200">
        <div className="text-xs text-gray-600 mb-1">Auto-Type Status</div>
        <div className="text-sm font-bold">
          {isPaused ? (
            <span className="text-red-600">🚫 PAUSED (User Active)</span>
          ) : (
            <span className="text-green-600">✅ RUNNING (User Idle)</span>
          )}
        </div>
      </div>

      {/* Last Activity */}
      {lastActivity && (
        <div className="mb-3 p-2 rounded bg-gray-50">
          <div className="text-xs text-gray-500">Last Activity</div>
          <div className="text-sm font-medium">
            {lastActivity.type} @ {new Date(lastActivity.timestamp).toLocaleTimeString()}
          </div>
        </div>
      )}

      {/* Activity Log */}
      <div className="mb-3">
        <div className="text-xs text-gray-500 mb-1">Activity Log</div>
        <div className="bg-gray-50 rounded p-2 max-h-32 overflow-y-auto">
          {activityLog.length > 0 ? (
            <div className="space-y-1">
              {activityLog.map((log, i) => (
                <div key={i} className="text-xs text-gray-700 font-mono">
                  {log}
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-gray-400">No activity yet...</div>
          )}
        </div>
      </div>

      {/* Manual Controls */}
      <div className="flex gap-2">
        <button
          onClick={forcePause}
          className="flex-1 px-3 py-2 bg-red-500 text-white text-sm font-medium rounded hover:bg-red-600 transition"
        >
          Force Pause
        </button>
        <button
          onClick={forceResume}
          className="flex-1 px-3 py-2 bg-green-500 text-white text-sm font-medium rounded hover:bg-green-600 transition"
        >
          Force Resume
        </button>
      </div>

      {/* Instructions */}
      <div className="mt-3 p-2 bg-blue-50 rounded border border-blue-200">
        <div className="text-xs text-blue-900">
          <strong>Test:</strong>
          <ul className="mt-1 space-y-1 list-disc list-inside">
            <li>Scroll → Status becomes ACTIVE</li>
            <li>Move mouse → Status becomes ACTIVE</li>
            <li>Type on keyboard → Status becomes ACTIVE</li>
            <li>Wait 2 seconds → Status becomes IDLE</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
