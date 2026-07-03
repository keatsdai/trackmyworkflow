// Track my Workflow - Background Script

let currentTabId = null;
let currentStartTime = null;
let currentUrl = null;
let currentProjectId = null;

// Initialize when extension loads
chrome.runtime.onInstalled.addListener(() => {
  console.log('Track my Workflow installed!');
  
  // Set up weekly reset alarm (every Monday at midnight)
  chrome.alarms.create('weeklyReset', {
    when: getNextMonday(),
    periodInMinutes: 10080 // 7 days in minutes
  });
  
  // Initialize storage if needed
  chrome.storage.local.get(['projects', 'timeData', 'workHistory'], (result) => {
    if (!result.projects) {
      chrome.storage.local.set({ projects: [] });
    }
    if (!result.timeData) {
      chrome.storage.local.set({ timeData: {} });
    }
    if (!result.workHistory) {
      chrome.storage.local.set({ workHistory: [] });
    }
  });
});

// Helper function to get next Monday at midnight
function getNextMonday() {
  const now = new Date();
  const daysUntilMonday = (8 - now.getDay()) % 7 || 7;
  const nextMonday = new Date(now);
  nextMonday.setDate(now.getDate() + daysUntilMonday);
  nextMonday.setHours(0, 0, 0, 0);
  return nextMonday.getTime();
}

// Get time of day category
function getTimeOfDay() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Morning';
  if (hour >= 12 && hour < 17) return 'Afternoon';
  if (hour >= 17 && hour < 21) return 'Evening';
  return 'Night';
}

// Listen for weekly reset alarm
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'weeklyReset') {
    console.log('Resetting weekly time data');
    chrome.storage.local.set({ timeData: {} });
  }
});

// Track when tab becomes active
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  await saveCurrentTime();
  
  try {
    const tab = await chrome.tabs.get(activeInfo.tabId);
    if (tab && tab.url) {
      startTracking(tab.id, tab.url);
    }
  } catch (error) {
    console.log('Could not get tab info:', error);
  }
});

// Track when tab URL changes
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.url && tabId === currentTabId) {
    await saveCurrentTime();
    startTracking(tabId, changeInfo.url);
  }
});

// Track when window focus changes
chrome.windows.onFocusChanged.addListener(async (windowId) => {
  if (windowId === chrome.windows.WINDOW_ID_NONE) {
    // Browser lost focus
    await saveCurrentTime();
    currentTabId = null;
  } else {
    // Browser gained focus
    try {
      const [tab] = await chrome.tabs.query({ active: true, windowId: windowId });
      if (tab && tab.url) {
        startTracking(tab.id, tab.url);
      }
    } catch (error) {
      console.log('Could not get active tab:', error);
    }
  }
});

// Start tracking a tab
function startTracking(tabId, url) {
  // Only track valid URLs (not chrome:// or other internal pages)
  if (!url || url.startsWith('chrome://') || url.startsWith('chrome-extension://')) {
    return;
  }
  
  currentTabId = tabId;
  currentUrl = url;
  currentStartTime = Date.now();
  console.log('Started tracking:', url);
}

// Save accumulated time for current tab
async function saveCurrentTime() {
  if (!currentStartTime || !currentUrl) return;
  
  const timeSpent = Date.now() - currentStartTime;
  const seconds = Math.floor(timeSpent / 1000);
  
  if (seconds < 1) return; // Ignore very short times
  
  try {
    // Find which project this URL belongs to
    const result = await chrome.storage.local.get(['projects', 'timeData', 'workHistory']);
    const projects = result.projects || [];
    const timeData = result.timeData || {};
    const workHistory = result.workHistory || [];
    
    const project = findProjectForUrl(currentUrl, projects);
    
    if (project) {
      // Add time to this project
      if (!timeData[project.id]) {
        timeData[project.id] = 0;
      }
      timeData[project.id] += seconds;
      
      // Add to work history
      const historyEntry = {
        id: Date.now().toString(),
        projectId: project.id,
        projectName: project.name,
        category: project.category || 'Uncategorized',
        url: currentUrl,
        startTime: new Date(currentStartTime).toISOString(),
        endTime: new Date().toISOString(),
        duration: seconds,
        timeOfDay: getTimeOfDay()
      };
      
      workHistory.push(historyEntry);
      
      // Keep only last 500 entries to prevent storage bloat
      if (workHistory.length > 500) {
        workHistory.shift();
      }
      
      await chrome.storage.local.set({ timeData, workHistory });
      console.log(`Added ${seconds}s to project: ${project.name} (${getTimeOfDay()})`);
      
      // Check if near or over cap
      if (project.weeklyCap) {
        const percentUsed = (timeData[project.id] / (project.weeklyCap * 3600)) * 100;
        
        if (percentUsed >= 100) {
          showNotification(project.name, '⛔ You have exceeded your weekly time cap!');
        } else if (percentUsed >= 90) {
          showNotification(project.name, '⚠️ You are at 90% of your weekly time cap!');
        }
      }
    }
  } catch (error) {
    console.error('Error saving time:', error);
  }
  
  currentStartTime = null;
  currentUrl = null;
  currentProjectId = null;
}

// Find which project a URL belongs to
function findProjectForUrl(url, projects) {
  // Safety check: make sure url exists and is a string
  if (!url || typeof url !== 'string') {
    return null;
  }
  
  for (const project of projects) {
    if (project.urlPatterns && project.urlPatterns.length > 0) {
      for (const pattern of project.urlPatterns) {
        if (pattern && url.includes(pattern)) {
          return project;
        }
      }
    }
  }
  return null;
}

// Show notification to user
function showNotification(projectName, message) {
  chrome.notifications.create('', {
    type: 'basic',
    iconUrl: 'icon48.png',
    title: `Track my Workflow - ${projectName}`,
    message: message,
    priority: 2
  }, (notificationId) => {
    if (chrome.runtime.lastError) {
      console.log('Notification error:', chrome.runtime.lastError);
    }
  });
}

// Detect when user goes idle
chrome.idle.onStateChanged.addListener((state) => {
  if (state === 'idle' || state === 'locked') {
    saveCurrentTime();
    currentTabId = null;
  }
});