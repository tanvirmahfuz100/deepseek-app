const { electronAPI } = window;

// Get current shortcuts from main process
const currentShortcuts = electronAPI.getShortcuts();

let listeningField = null;
let tempShortcut = '';

function setupShortcutRecorder(elementId, currentValue) {
  const element = document.getElementById(elementId);
  element.textContent = currentValue || 'Not set';
  
  element.addEventListener('click', () => {
    if (listeningField) {
      listeningField.classList.remove('recording');
    }
    listeningField = element;
    listeningField.classList.add('recording');
    listeningField.textContent = '⌨️ Press keys...';
    tempShortcut = '';
  });
}

function normalizeShortcut(shortcut) {
  // Convert to Electron format: e.g., "Alt+Space", "CommandOrControl+Shift+N"
  // Basic normalization: remove extra spaces, capitalize modifiers
  let parts = shortcut.split('+').map(p => p.trim());
  parts = parts.map(p => {
    const lower = p.toLowerCase();
    if (lower === 'ctrl') return 'Ctrl';
    if (lower === 'alt') return 'Alt';
    if (lower === 'shift') return 'Shift';
    if (lower === 'meta' || lower === 'cmd' || lower === 'command') return 'CommandOrControl';
    // For non-modifiers, capitalize first letter (Space, N, etc.)
    return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
  });
  return parts.join('+');
}

function validateShortcuts(open, minimize, newChat) {
  if (open === minimize && minimize !== 'Not set' && minimize !== '') {
    return 'Open and Minimize shortcuts cannot be the same';
  }
  if (open === newChat && newChat !== 'Not set' && newChat !== '') {
    return 'Open and New Chat shortcuts cannot be the same';
  }
  return null;
}

function keydownHandler(e) {
  if (!listeningField) return;
  
  e.preventDefault();
  e.stopPropagation();
  
  const modifiers = [];
  if (e.ctrlKey) modifiers.push('Ctrl');
  if (e.altKey) modifiers.push('Alt');
  if (e.shiftKey) modifiers.push('Shift');
  if (e.metaKey) modifiers.push('CommandOrControl');
  
  let key = '';
  if (e.code === 'Space') key = 'Space';
  else if (e.code.startsWith('Key')) key = e.code.slice(3);
  else if (e.code.startsWith('Digit')) key = e.code.slice(5);
  else if (e.code === 'Minus') key = '-';
  else if (e.code === 'Equal') key = '=';
  else key = e.key.toUpperCase();
  
  if (modifiers.length === 0 && key !== 'Space' && key.length === 1) {
    // Single letter without modifier – require at least one modifier for global shortcuts
    listeningField.textContent = '❌ Need modifier (Ctrl/Alt/Shift)';
    setTimeout(() => {
      if (listeningField === listeningField) {
        listeningField.textContent = tempShortcut || 'Click to set';
        listeningField.classList.remove('recording');
        listeningField = null;
      }
    }, 1000);
    return;
  }
  
  let shortcut = [...modifiers, key].join('+');
  shortcut = normalizeShortcut(shortcut);
  tempShortcut = shortcut;
  listeningField.textContent = shortcut;
  listeningField.classList.remove('recording');
  
  // Store in temporary variable
  const fieldId = listeningField.id;
  if (fieldId === 'openInput') window.newOpenShortcut = shortcut;
  else if (fieldId === 'minimizeInput') window.newMinimizeShortcut = shortcut;
  else if (fieldId === 'newChatInput') window.newChatShortcut = shortcut;
  
  listeningField = null;
}

document.addEventListener('keydown', keydownHandler);

window.addEventListener('beforeunload', () => {
  document.removeEventListener('keydown', keydownHandler);
});

// Initialize with existing values
setupShortcutRecorder('openInput', currentShortcuts.open);
setupShortcutRecorder('minimizeInput', currentShortcuts.minimize);
setupShortcutRecorder('newChatInput', currentShortcuts.newChat);

// Save button
document.getElementById('saveBtn').addEventListener('click', () => {
  const openShortcut = document.getElementById('openInput').textContent;
  const minimizeShortcut = document.getElementById('minimizeInput').textContent;
  const newChatShortcut = document.getElementById('newChatInput').textContent;
  
  if (openShortcut === 'Click to set' || openShortcut === 'Not set' || openShortcut.includes('Press keys')) {
    document.getElementById('status').textContent = '❌ Please set a shortcut for Open/Show';
    return;
  }
  
  const validationError = validateShortcuts(
    openShortcut, 
    minimizeShortcut === 'Click to set' || minimizeShortcut === 'Not set' ? '' : minimizeShortcut, 
    newChatShortcut === 'Click to set' || newChatShortcut === 'Not set' ? '' : newChatShortcut
  );
  
  if (validationError) {
    document.getElementById('status').textContent = `❌ ${validationError}`;
    return;
  }
  
  electronAPI.saveShortcuts({
    open: openShortcut,
    minimize: minimizeShortcut === 'Click to set' || minimizeShortcut === 'Not set' ? '' : minimizeShortcut,
    newChat: newChatShortcut === 'Click to set' || newChatShortcut === 'Not set' ? '' : newChatShortcut
  });
  
  document.getElementById('status').textContent = '✅ Shortcuts saved! Window will close.';
  setTimeout(() => {
    window.close();
  }, 1000);
});