const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, desktopCapturer, screen, Notification } = require("electron");
const path = require("path");
const notifier = require("node-notifier");

// Services
const autoTypeService = require("./services/autoType");
const wsClient = require("./services/wsClient");

let floatWindow = null;
let tray = null;
let sessionId = null;
let wsUrl = "ws://localhost:8000";
let frontendUrl = "http://localhost:3000";

// ─── Create floating window ───────────────────────────────────────────────────

function createFloatWindow() {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;

  floatWindow = new BrowserWindow({
    width: 340,
    height: 480,
    x: width - 360,    // kanan layar
    y: Math.floor(height / 2) - 240,
    alwaysOnTop: true,
    frame: false,
    transparent: true,
    resizable: true,
    movable: true,
    skipTaskbar: false,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      preload: path.join(__dirname, "preload.js"),
    },
  });

  floatWindow.loadFile("float.html");

  // Keep always on top even when other apps get focus
  floatWindow.setAlwaysOnTop(true, "screen-saver");

  floatWindow.on("closed", () => { floatWindow = null; });
}

// ─── System tray ─────────────────────────────────────────────────────────────

function createTray() {
  // Simple tray icon (fallback jika icon.png tidak ada)
  const icon = nativeImage.createEmpty();
  tray = new Tray(icon);

  const contextMenu = Menu.buildFromTemplate([
    {
      label: "Proxie Float",
      enabled: false,
    },
    { type: "separator" },
    {
      label: "Tampilkan Window",
      click: () => { if (floatWindow) floatWindow.show(); else createFloatWindow(); },
    },
    {
      label: "Sembunyikan Window",
      click: () => { if (floatWindow) floatWindow.hide(); },
    },
    { type: "separator" },
    {
      label: "Set Session ID",
      click: () => {
        if (floatWindow) {
          floatWindow.webContents.executeJavaScript("prompt('Masukkan Session ID:')").then((id) => {
            if (id) sessionId = id;
          });
        }
      },
    },
    { type: "separator" },
    { label: "Keluar", click: () => app.quit() },
  ]);

  tray.setContextMenu(contextMenu);
  tray.setToolTip("Proxie Float — always on top");
  tray.on("click", () => {
    if (floatWindow) {
      if (floatWindow.isVisible()) floatWindow.hide();
      else floatWindow.show();
    } else {
      createFloatWindow();
    }
  });
}

// ─── IPC handlers ─────────────────────────────────────────────────────────────

// Screenshot capture — dipanggil dari renderer
ipcMain.handle("capture-screenshot", async (event, region) => {
  try {
    const sources = await desktopCapturer.getSources({
      types: ["screen"],
      thumbnailSize: {
        width: region ? region.width : 1920,
        height: region ? region.height : 1080,
      },
    });

    if (sources.length === 0) return null;
    const source = sources[0];
    const thumbnail = source.thumbnail;

    if (!thumbnail) return null;

    // Kalau ada region, crop
    if (region) {
      const cropped = thumbnail.crop({
        x: region.x || 0,
        y: region.y || 0,
        width: region.width || thumbnail.getSize().width,
        height: region.height || thumbnail.getSize().height,
      });
      return cropped.toDataURL();
    }

    return thumbnail.toDataURL();
  } catch (err) {
    console.error("Screenshot failed:", err);
    return null;
  }
});

// Connect ke WebSocket session
ipcMain.on("set-session", (event, { id, ws, frontend }) => {
  sessionId = id;
  if (ws) wsUrl = ws;
  if (frontend) frontendUrl = frontend;
  console.log("Session set:", sessionId);
  
  // Connect WebSocket
  if (sessionId && wsUrl) {
    const token = process.env.PROXIE_TOKEN || "proxie-secret-token-ganti-ini";
    wsClient.connect(sessionId, wsUrl, token);
  }
});

// Get config
ipcMain.handle("get-config", () => ({
  sessionId,
  wsUrl,
  frontendUrl,
  token: process.env.PROXIE_TOKEN || "proxie-secret-token-ganti-ini",
}));

// Test notification (for TEST 6.2)
ipcMain.on("test-notification", (event) => {
  console.log('[Main] Test notification triggered');
  
  // Run test script
  setTimeout(async () => {
    console.log('[Main] Starting auto-type test...');
    
    const testText = `Notification Test from Electron!

If you see a Windows notification popup after this completes, TEST PASSED! 🎉`;

    try {
      await autoTypeService.type(testText, {
        typo_level: 'rare',
        autoFocus: false, // Manual focus to Notepad
      });
      
      console.log('[Main] Auto-type completed! Notification should appear.');
    } catch (error) {
      console.error('[Main] Auto-type failed:', error);
    }
  }, 5000);
  
  // Send response to renderer
  event.reply('test-notification-started', { countdown: 5 });
});

// Trigger auto-type from UI button
ipcMain.on("trigger-auto-type", (event, data) => {
  console.log('[Main] Auto-type triggered from UI:', data);
  
  const { text, session_id, typo_level, autoFocus } = data;
  
  if (!text) {
    console.error('[Main] Auto-type failed: No text provided');
    return;
  }
  
  // Give user time to switch to target window
  setTimeout(async () => {
    console.log('[Main] Starting auto-type...');
    
    try {
      await autoTypeService.type(text, {
        typo_level: typo_level || 'rare',
        autoFocus: autoFocus || false,
      });
      
      console.log('[Main] Auto-type completed successfully!');
      
      // Notify renderer
      if (floatWindow) floatWindow.webContents.send('auto-type-status', { status: 'completed', session_id });
    } catch (error) {
      console.error('[Main] Auto-type failed:', error);
      if (floatWindow) floatWindow.webContents.send('auto-type-status', { status: 'error', error: error.message });
    }
  }, 100);
});

// ─── STEP MODE: Field Pointer ─────────────────────────────────────────────────
// User klik "Tunjuk & Ketik" → window jadi kecil + semitransparent
// Tunggu user klik field di app lain
// Deteksi via mouse click → langsung type

let fieldPointerMode = false;
let fieldPointerText = "";
let fieldPointerStepIndex = -1;

ipcMain.on("start-field-pointer", (event, data) => {
  console.log('[Main] Field pointer mode started');
  fieldPointerMode = true;
  fieldPointerText = data.text || "";
  fieldPointerStepIndex = data.stepIndex !== undefined ? data.stepIndex : -1;
  
  // Shrink window & make semi-transparent
  if (floatWindow) {
    floatWindow.setOpacity(0.7);
    floatWindow.setSize(260, 60);
    floatWindow.setAlwaysOnTop(true, "screen-saver");
  }
  
  // Poll: tunggu sampai user klik di luar window (mouse button down + window tidak focused)
  let pollCount = 0;
  const maxPoll = 300; // 30 detik max
  
  const pollInterval = setInterval(async () => {
    pollCount++;
    
    // Timeout
    if (pollCount > maxPoll) {
      clearInterval(pollInterval);
      fieldPointerMode = false;
      if (floatWindow) {
        floatWindow.setOpacity(1);
        floatWindow.setSize(340, 580);
        floatWindow.webContents.send('field-pointer-cancelled', {});
      }
      return;
    }
    
    // Cek apakah floatWindow kehilangan focus (user klik ke app lain)
    if (floatWindow && !floatWindow.isFocused() && fieldPointerMode) {
      clearInterval(pollInterval);
      fieldPointerMode = false;
      
      // Restore window
      if (floatWindow) {
        floatWindow.setOpacity(1);
        floatWindow.setSize(340, 580);
      }
      
      // Tunggu sebentar biar klik user selesai & cursor ada di field
      await new Promise(r => setTimeout(r, 300));
      
      console.log('[Main] Field detected! Starting auto-type for step', fieldPointerStepIndex);
      
      // Mulai typing
      try {
        await autoTypeService.type(fieldPointerText, {
          typo_level: 'rare',
          autoFocus: false,
        });
        
        if (floatWindow) {
          floatWindow.webContents.send('auto-type-status', {
            status: 'completed',
            stepIndex: fieldPointerStepIndex,
          });
        }
      } catch (err) {
        console.error('[Main] Auto-type error:', err);
        if (floatWindow) {
          floatWindow.webContents.send('auto-type-status', {
            status: 'error',
            stepIndex: fieldPointerStepIndex,
            error: err.message,
          });
        }
      }
    }
  }, 100);
});

// Pause auto-type
ipcMain.on("pause-auto-type", () => {
  console.log('[Main] Pause auto-type');
  autoTypeService.pause();
  if (floatWindow) floatWindow.webContents.send('auto-type-status', { status: 'paused' });
});

// Resume auto-type
ipcMain.on("resume-auto-type", () => {
  console.log('[Main] Resume auto-type');
  autoTypeService.resume();
  if (floatWindow) floatWindow.webContents.send('auto-type-status', { status: 'typing' });
});

// Stop auto-type
ipcMain.on("stop-auto-type", () => {
  console.log('[Main] Stop auto-type');
  autoTypeService.stop();
  fieldPointerMode = false;
  if (floatWindow) {
    floatWindow.setOpacity(1);
    floatWindow.setSize(340, 580);
    floatWindow.webContents.send('auto-type-status', { status: 'idle' });
  }
});

// Get auto-type status
ipcMain.handle("get-auto-type-status", () => {
  return autoTypeService.getStatus();
});

// Window controls
ipcMain.on("minimize-window", () => {
  if (floatWindow) floatWindow.minimize();
});

ipcMain.on("close-window", () => {
  if (floatWindow) floatWindow.close();
});

// ─── App lifecycle ─────────────────────────────────────────────────────────────

// Setup services integration
function setupServices() {
  // Auto-type completion → Show notification
  autoTypeService.onComplete((data) => {
    if (data.success) {
      const duration = Math.round(data.duration_ms / 1000);
      const message = `Auto-type completed! ${data.text_length} characters in ${duration}s`;
      
      console.log('[Main]', message);
      
      // Show system notification (with fallback)
      try {
        if (Notification.isSupported()) {
          new Notification({
            title: 'Proxie Auto-Type ✅',
            body: message,
            silent: false,
          }).show();
          console.log('[Main] Electron notification shown');
        } else {
          // Fallback to node-notifier
          notifier.notify({
            title: 'Proxie Auto-Type ✅',
            message: message,
            sound: true,
            wait: false,
          });
          console.log('[Main] node-notifier notification shown');
        }
      } catch (error) {
        console.error('[Main] Notification failed:', error);
        
        // Last resort: node-notifier
        notifier.notify({
          title: 'Proxie Auto-Type ✅',
          message: message,
          sound: true,
          wait: false,
        });
        console.log('[Main] Fallback notification shown');
      }
      
      // Send to backend via WebSocket
      wsClient.send({
        type: 'auto_type_complete',
        ...data,
      });
      
      // Notify renderer
      if (floatWindow) {
        floatWindow.webContents.send('auto-type-complete', data);
      }
    } else {
      console.error('[Main] Auto-type failed:', data.error);
      
      // Show error notification
      try {
        if (Notification.isSupported()) {
          new Notification({
            title: 'Proxie Auto-Type ❌',
            body: `Auto-type failed: ${data.error}`,
            silent: false,
          }).show();
        } else {
          notifier.notify({
            title: 'Proxie Auto-Type ❌',
            message: `Auto-type failed: ${data.error}`,
            sound: true,
            wait: false,
          });
        }
      } catch (error) {
        console.error('[Main] Error notification failed:', error);
      }
    }
  });

  // WebSocket → Auto-type commands
  wsClient.on('auto_type', (data) => {
    console.log('[Main] Auto-type command received');
    autoTypeService.type(data.text, data.options || {});
  });

  // WebSocket → Typing profile
  wsClient.on('typing_profile', (data) => {
    console.log('[Main] Typing profile received');
    autoTypeService.loadProfile(data.profile);
  });

  // WebSocket → Pause (from web activity detection)
  wsClient.on('pause', () => {
    console.log('[Main] Pause command received from web');
    autoTypeService.pause();
  });

  // WebSocket → Resume (from web activity detection)
  wsClient.on('resume', () => {
    console.log('[Main] Resume command received from web');
    autoTypeService.resume();
  });

  console.log('[Main] Services initialized (auto-type + websocket)');
}

app.whenReady().then(() => {
  createFloatWindow();
  createTray();
  setupServices();

  app.on("activate", () => {
    if (!floatWindow) createFloatWindow();
  });
});

app.on("window-all-closed", () => {
  // Jangan quit saat window ditutup — tetap jalan di tray
  // app.quit() hanya dipanggil dari menu tray
});

app.on("before-quit", () => {
  // Cleanup services
  wsClient.disconnect();
  autoTypeService.stop();
  console.log('[Main] Services stopped');
});

// Command line args untuk set session ID langsung
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--session" && args[i + 1]) {
    sessionId = args[i + 1];
  }
  if (args[i] === "--ws" && args[i + 1]) {
    wsUrl = args[i + 1];
  }
}
