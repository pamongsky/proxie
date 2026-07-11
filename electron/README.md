# Proxie Electron Float App

**System-wide auto-type and activity detection desktop app.**

## 🚀 Quick Start

```bash
# Install dependencies
npm install

# Start app
npm start

# Run tests
node test-autotype.js        # Test auto-typing
node test-activity.js         # Test activity detection
node test-integration.js      # Test full integration
```

---

## ✅ Features

- ✅ **Auto-Type**: Type to ANY application (not just browser)
- ✅ **Activity Detection**: System-wide keyboard detection
- ✅ **Typing Profile**: Natural speed, variance, typos from Phase 4
- ✅ **Pause/Resume**: Auto-pause when user is active
- ✅ **WebSocket**: Connect to Proxie backend
- ✅ **Always On Top**: Floating window stays visible
- ✅ **System Tray**: Minimize to tray, quick controls

---

## 📦 Dependencies

```json
{
  "@nut-tree-fork/nut-js": "^4.2.6",           // Auto-type (pure JS, no build)
  "node-global-key-listener": "^0.1.1",        // Activity detection (pure JS)
  "ws": "^8.21.0",                             // WebSocket client
  "axios": "^1.18.1",                          // HTTP client
  "electron": "^31.0.0"                        // Electron framework
}
```

**No Visual Studio Build Tools needed!** ✅

---

## 🧪 Testing

### **Test 1: Auto-Type**
```bash
# 1. Open Notepad
notepad.exe

# 2. Run test
node test-autotype.js

# 3. Quickly click Notepad
# 4. Watch auto-typing!
```

### **Test 2: Activity Detection**
```bash
node test-activity.js

# Type anywhere → See "USER ACTIVE"
# Stop 2s → See "USER IDLE"
```

### **Test 3: Integration**
```bash
# Open Notepad, then:
node test-integration.js

# Auto-type starts
# Move/type → Pauses
# Idle 2s → Resumes
```

---

## 🏗️ Architecture

```
services/
├── autoType.js          ← Auto-type engine (@nut-tree-fork/nut-js)
├── activityDetector.js  ← Activity detection (node-global-key-listener)
└── wsClient.js          ← WebSocket client

main.js                  ← Main process (service integration)
preload.js               ← IPC bridge
float.html               ← Floating window UI
```

---

## 🔧 Configuration

### **Environment Variables**
```bash
PROXIE_TOKEN=proxie-secret-token-ganti-ini
```

### **Command Line Args**
```bash
npm start -- --session abc123 --ws ws://localhost:8000
```

---

## 🎯 Use Cases

### **1. Text Interview (Micro1)**
```
User opens Micro1 text interview
  ↓
Proxie detects question
  ↓
AI generates answer
  ↓
Backend sends "auto_type" command
  ↓
Electron types answer to Micro1 input field
```

### **2. Coding Challenge**
```
User screenshots coding challenge
  ↓
AI analyzes and generates solution
  ↓
Electron auto-types solution
  ↓
User reviews and submits
```

---

## 🛠️ Development

### **File Structure**
```
electron/
├── main.js                # Main process
├── preload.js             # IPC bridge
├── float.html             # UI
├── services/              # Core services
│   ├── autoType.js        # Auto-typing
│   ├── activityDetector.js # Activity detection
│   └── wsClient.js        # WebSocket client
├── test-*.js              # Test scripts
├── package.json           # Dependencies
├── README.md              # This file
└── SETUP.md               # Setup guide
```

### **Add New Features**
1. Create service in `services/`
2. Import in `main.js`
3. Setup in `setupServices()`
4. Test with test script

---

## 📚 Documentation

- [PHASE_6_ELECTRON_APP.md](../PHASE_6_ELECTRON_APP.md) - Complete documentation
- [SETUP.md](./SETUP.md) - Setup guide
- [Architecture](../ARCHITECTURE.md) - System architecture

---

## 🐛 Troubleshooting

**App won't start?**
```bash
rm -rf node_modules package-lock.json
npm install
npm start
```

**Auto-type not working?**
- Check: Target window is focused
- Check: Console for errors
- Try: Restart app

**Activity detection not working?**
- Check: node-global-key-listener installed
- Check: Running with admin rights (if needed)
- Note: Currently keyboard-only (mouse coming)

---

## 🔒 Security

- ✅ Runs locally (no remote code execution)
- ✅ Controls YOUR laptop only
- ✅ Open source (code visible)
- ✅ No data sent to third parties
- ⚠️ Build from source (don't download .exe from untrusted sources)

---

## 🎉 Status

**Phase 6:** ✅ 95% Complete - Ready to Test

**Next:** Frontend integration (Phase 7)

---

## 📞 Support

Issues? Check:
1. Console logs for errors
2. Dependencies installed correctly
3. Backend running (for WebSocket)
4. Session ID configured

**Logs:**
```bash
# Electron DevTools console (Ctrl+Shift+I in float window)
# Terminal output (npm start)
```
