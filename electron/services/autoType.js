/**
 * Auto-Type Service
 * 
 * Character-by-character typing simulation using nut-js.
 * Uses typing profile from Phase 4 for natural speed/variance.
 */

const { keyboard, Key, mouse, screen } = require('@nut-tree-fork/nut-js');

class AutoTypeService {
  constructor() {
    this.isTyping = false;
    this.isPaused = false;
    this.currentQueue = [];
    this.typingProfile = null;
    this.completionCallbacks = []; // Callbacks when typing completes
    
    // Default profile (if no profile loaded)
    this.defaultProfile = {
      wpm: 60,
      avg_keystroke_duration: 50,
      avg_pause_between_keys: 100,
      avg_pause_between_words: 250,
      typo_rate: 0.02, // 2% (will be overridden by typo_level)
      variance: 0.15,
    };
    
    // Typo level presets
    this.typoLevels = {
      rare: 0.01,      // 1% typo rate (1 typo per 100 chars)
      medium: 0.03,    // 3% typo rate (3 typos per 100 chars)
      frequent: 0.05,  // 5% typo rate (5 typos per 100 chars)
    };
    
    // Configure nut-js
    keyboard.config.autoDelayMs = 0; // We handle delays manually
  }

  /**
   * Load typing profile from backend.
   */
  async loadProfile(profileData) {
    this.typingProfile = profileData || this.defaultProfile;
    console.log('[AutoType] Profile loaded:', this.typingProfile);
  }

  /**
   * Start auto-typing text with enhanced natural human behaviors.
   * 
   * @param {string} text - Text to type
   * @param {Object} options - Typing options
   * @param {string} options.typo_level - Typo frequency: 'rare', 'medium', 'frequent'
   * @param {boolean} options.simulateTypos - Enable typo simulation (default: true)
   * @param {boolean} options.autoFocus - Auto-click window before typing (default: false)
   * @param {number} options.focusDelay - Delay after focus before typing (ms, default: 500)
   * @param {Object} options.platform_rules - Platform-specific rules
   * @param {boolean} options.platform_rules.allow_backspace - Allow backspace for typo correction (default: true)
   */
  async type(text, options = {}) {
    if (this.isTyping) {
      console.warn('[AutoType] Already typing. Queue or cancel first.');
      return;
    }

    this.isTyping = true;
    this.isPaused = false;
    
    const profile = this.typingProfile || this.defaultProfile;
    
    // Get typo rate from level or use profile default
    const typoLevel = options.typo_level || 'rare';
    const typoRate = this.typoLevels[typoLevel] || this.typoLevels.rare;
    
    // Platform rules
    const platformRules = options.platform_rules || {};
    const allowBackspace = platformRules.allow_backspace !== false; // Default: true
    
    console.log('[AutoType] Starting:', text.substring(0, 50) + '...');
    console.log('[AutoType] Profile WPM:', profile.wpm, 'Variance:', profile.variance);
    console.log('[AutoType] Typo Level:', typoLevel, '(' + (typoRate * 100) + '%)');
    console.log('[AutoType] Platform Rules:', { allow_backspace: allowBackspace });

    const startTime = Date.now(); // Track duration

    // Auto-focus window if requested
    if (options.autoFocus) {
      console.log('[AutoType] Auto-focusing target window...');
      try {
        // Click at current mouse position to focus window
        await mouse.click(mouse.Button.LEFT);
        
        // Wait for window to focus
        const focusDelay = options.focusDelay || 500;
        await this.sleep(focusDelay);
        console.log('[AutoType] Window focused ✅');
      } catch (error) {
        console.warn('[AutoType] Auto-focus failed:', error.message);
        console.warn('[AutoType] Continuing anyway...');
      }
    }

    try {
      for (let i = 0; i < text.length; i++) {
        // Check if paused (can be paused via external command)
        if (this.isPaused) {
          console.log('[AutoType] Paused at char', i);
          await this.waitForResume();
        }

        const char = text[i];
        const nextChar = text[i + 1];
        const prevChar = text[i - 1];
        
        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        // NATURAL BEHAVIOR: Random Typo with Recovery
        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        const shouldMakeTypo = Math.random() < (options.simulateTypos !== false ? typoRate : 0);
        
        // PLATFORM RULE: Skip typo correction if backspace not allowed
        if (shouldMakeTypo && char.match(/[a-zA-Z]/) && allowBackspace) {
          // Type wrong character
          const wrongChar = this.getRandomNearbyKey(char);
          await this.typeChar(wrongChar);
          await this.sleep(profile.avg_pause_between_keys * 0.8);
          
          // Continue typing 1-3 more characters before noticing
          const charsBeforeNoticing = this.randomBetween(1, 3);
          let extraChars = [];
          
          for (let j = 1; j <= charsBeforeNoticing && (i + j) < text.length; j++) {
            const nextChar = text[i + j];
            await this.typeChar(nextChar);
            extraChars.push(nextChar);
            await this.sleep(profile.avg_pause_between_keys * 0.8);
          }
          
          // Realize mistake → Pause to "notice"
          const noticePause = this.randomBetween(300, 800);
          console.log('[AutoType] Typo! Pausing', noticePause, 'ms to notice');
          await this.sleep(noticePause);
          
          // Backspace CHARACTER-BY-CHARACTER (like real human!)
          for (let j = 0; j <= extraChars.length; j++) {
            await keyboard.type(Key.Backspace);
            await this.sleep(profile.avg_pause_between_keys * 0.7);
          }
          
          // Pause to "think/recheck"
          const thinkPause = this.randomBetween(500, 1500);
          console.log('[AutoType] Thinking pause:', thinkPause, 'ms');
          await this.sleep(thinkPause);
          
          // Type correct character
          await this.typeChar(char);
          
          // Re-type the extra chars that were deleted
          for (let j = 0; j < extraChars.length; j++) {
            await this.sleep(profile.avg_pause_between_keys);
            await this.typeChar(extraChars[j]);
          }
          
          // Skip the chars we already typed
          i += extraChars.length;
        } 
        // PLATFORM RULE: Type typo but DON'T correct (no backspace allowed)
        else if (shouldMakeTypo && char.match(/[a-zA-Z]/) && !allowBackspace) {
          // Just type the wrong character and continue
          const wrongChar = this.getRandomNearbyKey(char);
          console.log('[AutoType] Typo (no correction allowed):', char, '→', wrongChar);
          await this.typeChar(wrongChar);
        }
        // Type normally
        else {
          // Type character normally
          await this.typeChar(char);
        }
        
        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        // NATURAL BEHAVIOR: Contextual Pauses
        // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        let delay;
        
        // Longer pause after punctuation (thinking/reading)
        if (['.', '!', '?', ';', ':'].includes(char)) {
          delay = this.randomBetween(800, 1500);
          console.log('[AutoType] Punctuation pause:', delay, 'ms');
        }
        // Longer pause after paragraph break
        else if (char === '\n' && nextChar === '\n') {
          delay = this.randomBetween(1000, 2000);
          console.log('[AutoType] Paragraph pause:', delay, 'ms');
        }
        // Normal pause between words
        else if (char === ' ') {
          delay = profile.avg_pause_between_words;
        }
        // Fast burst typing (simulate flow state)
        else if (Math.random() < 0.3 && i > 0 && prevChar !== ' ') {
          // 30% chance of burst typing (faster)
          delay = profile.avg_pause_between_keys * 0.6;
        }
        // Random micro-pause (natural hesitation)
        else if (Math.random() < 0.1) {
          delay = this.randomBetween(200, 500);
          console.log('[AutoType] Micro-pause:', delay, 'ms');
        }
        // Default pause between keys
        else {
          delay = profile.avg_pause_between_keys;
        }
        
        // Add variance (natural variation)
        delay = this.addVariance(delay, profile.variance);
        
        // Wait before next character
        await this.sleep(delay);
      }
      
      console.log('[AutoType] Completed successfully! 🎉');
      
      // Notify completion
      this.notifyCompletion({
        success: true,
        text_length: text.length,
        duration_ms: Date.now() - startTime,
        typo_level: typoLevel,
      });
    } catch (error) {
      console.error('[AutoType] Error:', error);
      
      // Notify error
      this.notifyCompletion({
        success: false,
        error: error.message,
      });
    } finally {
      this.isTyping = false;
    }
  }

  /**
   * Type a single character using nut-js.
   */
  async typeChar(char) {
    try {
      if (char === '\n') {
        await keyboard.type(Key.Enter);
      } else if (char === '\t') {
        await keyboard.type(Key.Tab);
      } else {
        // nut-js handles special characters and modifiers automatically
        await keyboard.type(char);
      }
    } catch (error) {
      console.error('[AutoType] Failed to type char:', char, error);
    }
  }

  /**
   * Add natural variance to delay.
   */
  addVariance(baseDelay, variance) {
    const variation = baseDelay * variance;
    const randomOffset = (Math.random() - 0.5) * 2 * variation;
    return Math.max(10, Math.round(baseDelay + randomOffset));
  }

  /**
   * Get random number between min and max.
   */
  randomBetween(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  /**
   * Get a nearby key for typo simulation (QWERTY layout).
   */
  getRandomNearbyKey(char) {
    const keyboardMap = {
      'q': ['w', 'a'],
      'w': ['q', 'e', 's'],
      'e': ['w', 'r', 'd'],
      'r': ['e', 't', 'f'],
      't': ['r', 'y', 'g'],
      'y': ['t', 'u', 'h'],
      'u': ['y', 'i', 'j'],
      'i': ['u', 'o', 'k'],
      'o': ['i', 'p', 'l'],
      'p': ['o', 'l'],
      'a': ['q', 's', 'z'],
      's': ['w', 'a', 'd', 'x'],
      'd': ['e', 's', 'f', 'c'],
      'f': ['r', 'd', 'g', 'v'],
      'g': ['t', 'f', 'h', 'b'],
      'h': ['y', 'g', 'j', 'n'],
      'j': ['u', 'h', 'k', 'm'],
      'k': ['i', 'j', 'l'],
      'l': ['o', 'k', 'p'],
      'z': ['a', 'x'],
      'x': ['z', 's', 'c'],
      'c': ['x', 'd', 'v'],
      'v': ['c', 'f', 'b'],
      'b': ['v', 'g', 'n'],
      'n': ['b', 'h', 'm'],
      'm': ['n', 'j'],
    };

    const lowerChar = char.toLowerCase();
    const nearbyKeys = keyboardMap[lowerChar];
    
    if (!nearbyKeys || nearbyKeys.length === 0) {
      // No nearby keys, return same char
      return char;
    }

    const randomKey = nearbyKeys[Math.floor(Math.random() * nearbyKeys.length)];
    
    // Preserve case
    return char === char.toUpperCase() ? randomKey.toUpperCase() : randomKey;
  }

  /**
   * Pause auto-typing.
   */
  pause() {
    if (this.isTyping) {
      this.isPaused = true;
      console.log('[AutoType] Paused');
    }
  }

  /**
   * Resume auto-typing.
   */
  resume() {
    if (this.isPaused) {
      this.isPaused = false;
      console.log('[AutoType] Resumed');
    }
  }

  /**
   * Stop auto-typing immediately.
   */
  stop() {
    this.isTyping = false;
    this.isPaused = false;
    this.currentQueue = [];
    console.log('[AutoType] Stopped');
  }

  /**
   * Wait for resume (when paused).
   */
  async waitForResume() {
    return new Promise((resolve) => {
      const checkInterval = setInterval(() => {
        if (!this.isPaused) {
          clearInterval(checkInterval);
          resolve();
        }
      }, 100);
    });
  }

  /**
   * Sleep utility.
   */
  sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Get status.
   */
  getStatus() {
    return {
      isTyping: this.isTyping,
      isPaused: this.isPaused,
      hasProfile: !!this.typingProfile,
    };
  }

  /**
   * Add completion callback.
   */
  onComplete(callback) {
    this.completionCallbacks.push(callback);
  }

  /**
   * Remove completion callback.
   */
  offComplete(callback) {
    this.completionCallbacks = this.completionCallbacks.filter(cb => cb !== callback);
  }

  /**
   * Notify all completion callbacks.
   */
  notifyCompletion(data) {
    this.completionCallbacks.forEach(callback => {
      try {
        callback(data);
      } catch (error) {
        console.error('[AutoType] Completion callback error:', error);
      }
    });
  }
}

module.exports = new AutoTypeService();
