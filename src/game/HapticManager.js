// Haptic Vibration API wrapper for mobile devices

class HapticManager {
  constructor() {
    this.enabled = true;
  }

  vibrate(pattern) {
    if (!this.enabled) return;
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(pattern);
      } catch (e) {
        // Ignored on unsupported browsers or restrictions
      }
    }
  }

  // Light tap on selection
  tap() {
    this.vibrate(10);
  }

  // Soft vibration on pour completion
  pour() {
    this.vibrate([15, 30, 25]);
  }

  // Victory celebration rhythm
  victory() {
    this.vibrate([40, 60, 40, 60, 100]);
  }

  // Error buzz
  error() {
    this.vibrate([30, 40, 30]);
  }

  // Mystery layer reveal pulse
  reveal() {
    this.vibrate([20, 40, 50]);
  }
}

export const hapticManager = new HapticManager();
