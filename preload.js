const { contextBridge, ipcRenderer } = require('electron');

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('electronAPI', {
  onTriggerNewChat: (callback) => {
    ipcRenderer.on('trigger-new-chat', callback);
  },
  getShortcuts: () => ipcRenderer.sendSync('get-shortcuts'),
  saveShortcuts: (shortcuts) => ipcRenderer.send('save-shortcuts', shortcuts),
  notifyNewChatFailed: () => ipcRenderer.send('new-chat-failed')
});

// Wait for DOM to be ready and set up new chat listener
window.addEventListener('DOMContentLoaded', () => {
  // This will be called when main process sends 'trigger-new-chat'
  window.electronAPI.onTriggerNewChat(async () => {
    // Try multiple selectors to find the "New Chat" button on DeepSeek
    const selectors = [
      'button[aria-label="New chat"]',
      'button[aria-label="New Chat"]',
      'div[role="button"]:has-text("New chat")',
      'a[href="/"]', // Sometimes home button acts as new chat
      '.sidebar-new-chat-btn',
      'button:has(svg):has(span:contains("New"))',
      'div[class*="new-chat"]',
      'button[class*="newchat"]'
    ];

    function clickNewChatButton() {
      for (const selector of selectors) {
        const btn = document.querySelector(selector);
        if (btn && btn.click) {
          btn.click();
          console.log('New chat clicked via selector:', selector);
          return true;
        }
      }
      // Fallback: look for any button with plus icon or containing "New"
      const allButtons = document.querySelectorAll('button, div[role="button"]');
      for (const btn of allButtons) {
        if (btn.innerText && btn.innerText.toLowerCase().includes('new') ||
            (btn.querySelector('svg') && btn.closest('button'))) {
          btn.click();
          console.log('New chat clicked via text/svg fallback');
          return true;
        }
      }
      return false;
    }

    function attemptNewChat() {
      if (!clickNewChatButton()) {
        // Last resort failed: notify main process to show warning
        window.electronAPI.notifyNewChatFailed();
      }
    }

    // Wait a tiny bit for any dynamic elements if needed
    if (document.readyState === 'loading') {
      window.addEventListener('load', attemptNewChat);
    } else {
      attemptNewChat();
    }
  });
});