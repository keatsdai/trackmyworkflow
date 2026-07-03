// Track my Workflow - Popup Script

document.addEventListener('DOMContentLoaded', async () => {
  await loadProjects();
  await loadWeeklySummary();
  await loadHistory();
  await loadAnalytics();
  
  // Tab switching
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  
  // Add project button
  document.getElementById('addProject').addEventListener('click', addProject);
  
  // History filter
  document.getElementById('historyFilter').addEventListener('change', loadHistory);
  
  // Allow Enter key to add project (on last URL field)
  document.getElementById('urlPattern5').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      addProject();
    }
  });
});

// Switch between tabs
function switchTab(tabName) {
  // Update buttons
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.classList.remove('active');
  });
  document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');
  
  // Update content
  document.querySelectorAll('.tab-content').forEach(content => {
    content.classList.remove('active');
  });
  document.getElementById(`${tabName}-tab`).classList.add('active');
  
  // Reload data for this tab
  if (tabName === 'history') {
    loadHistory();
  } else if (tabName === 'analytics') {
    loadAnalytics();
  }
}

// Add a new project
async function addProject() {
  const nameInput = document.getElementById('projectName');
  const categoryInput = document.getElementById('projectCategory');
  const capInput = document.getElementById('weeklyCap');
  
  const name = nameInput.value.trim();
  const category = categoryInput.value;
  const weeklyCap = parseFloat(capInput.value) || null;
  
  // Collect URL patterns from all 5 textboxes
  const urlPatterns = [];
  for (let i = 1; i <= 5; i++) {
    const urlInput = document.getElementById(`urlPattern${i}`);
    const pattern = urlInput.value.trim();
    if (pattern) {
      urlPatterns.push(pattern);
    }
  }
  
  if (!name) {
    alert('Please enter a project name');
    return;
  }
  
  if (urlPatterns.length === 0) {
    alert('Please enter at least one URL pattern to track');
    return;
  }
  
  // Get existing projects
  const result = await chrome.storage.local.get(['projects']);
  const projects = result.projects || [];
  
  // Create new project
  const newProject = {
    id: Date.now().toString(),
    name: name,
    category: category,
    weeklyCap: weeklyCap,
    urlPatterns: urlPatterns,
    createdAt: new Date().toISOString()
  };
  
  projects.push(newProject);
  
  // Save to storage
  await chrome.storage.local.set({ projects });
  
  // Clear inputs
  nameInput.value = '';
  capInput.value = '';
  for (let i = 1; i <= 5; i++) {
    document.getElementById(`urlPattern${i}`).value = '';
  }
  
  // Reload display
  await loadProjects();
  await loadWeeklySummary();
}

// Load and display all projects
async function loadProjects() {
  const result = await chrome.storage.local.get(['projects', 'timeData']);
  const projects = result.projects || [];
  const timeData = result.timeData || {};
  
  const projectsList = document.getElementById('projectsList');
  
  if (projects.length === 0) {
    projectsList.innerHTML = '<div class="empty-state">No projects yet. Add one above!</div>';
    return;
  }
  
  projectsList.innerHTML = '';
  
  projects.forEach(project => {
    const projectDiv = document.createElement('div');
    projectDiv.className = 'project-item';
    
    const timeSpent = timeData[project.id] || 0;
    const hours = (timeSpent / 3600).toFixed(1);
    
    let timeClass = '';
    let progressPercent = 0;
    let progressClass = '';
    
    if (project.weeklyCap) {
      progressPercent = Math.min((timeSpent / (project.weeklyCap * 3600)) * 100, 100);
      
      if (progressPercent >= 100) {
        timeClass = 'danger';
        progressClass = 'danger';
      } else if (progressPercent >= 90) {
        timeClass = 'warning';
        progressClass = 'warning';
      }
    }
    
    projectDiv.innerHTML = `
      <div class="project-name">
        ${escapeHtml(project.name)}
        <span class="category-badge">${escapeHtml(project.category || 'Uncategorized')}</span>
      </div>
      <div class="project-details">Tracking: ${project.urlPatterns.join(', ')}</div>
      ${project.weeklyCap ? `<div class="project-details">Weekly cap: ${project.weeklyCap} hours</div>` : ''}
      <div class="project-time ${timeClass}">
        ${hours} hours this week
        ${project.weeklyCap ? ` / ${project.weeklyCap} hours` : ''}
      </div>
      ${project.weeklyCap ? `
        <div class="progress-bar">
          <div class="progress-fill ${progressClass}" style="width: ${progressPercent}%"></div>
        </div>
      ` : ''}
      <button class="delete-btn" data-id="${project.id}">Delete Project</button>
    `;
    
    projectsList.appendChild(projectDiv);
  });
  
  // Add delete button listeners
  document.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', () => deleteProject(btn.dataset.id));
  });
}

// Delete a project
async function deleteProject(projectId) {
  if (!confirm('Are you sure you want to delete this project?')) {
    return;
  }
  
  const result = await chrome.storage.local.get(['projects', 'timeData']);
  const projects = result.projects || [];
  const timeData = result.timeData || {};
  
  // Remove project
  const updatedProjects = projects.filter(p => p.id !== projectId);
  
  // Remove time data
  delete timeData[projectId];
  
  await chrome.storage.local.set({ 
    projects: updatedProjects,
    timeData: timeData
  });
  
  await loadProjects();
  await loadWeeklySummary();
  await loadAnalytics();
}

// Load weekly summary
async function loadWeeklySummary() {
  const result = await chrome.storage.local.get(['projects', 'timeData']);
  const projects = result.projects || [];
  const timeData = result.timeData || {};
  
  const summaryDiv = document.getElementById('weeklySummary');
  
  if (projects.length === 0) {
    summaryDiv.innerHTML = '<div class="empty-state">Add projects to see your weekly summary</div>';
    return;
  }
  
  let totalSeconds = 0;
  let summaryHTML = '';
  
  projects.forEach(project => {
    const seconds = timeData[project.id] || 0;
    totalSeconds += seconds;
    
    if (seconds > 0) {
      const hours = (seconds / 3600).toFixed(1);
      summaryHTML += `
        <div class="project-details">
          <strong>${escapeHtml(project.name)}:</strong> ${hours} hours
        </div>
      `;
    }
  });
  
  const totalHours = (totalSeconds / 3600).toFixed(1);
  
  summaryDiv.innerHTML = `
    <div class="project-time" style="margin-bottom: 12px;">
      Total: ${totalHours} hours
    </div>
    ${summaryHTML || '<div class="empty-state">No time tracked yet this week</div>'}
  `;
}

// Load work history
async function loadHistory() {
  const result = await chrome.storage.local.get(['workHistory']);
  const workHistory = result.workHistory || [];
  const filter = document.getElementById('historyFilter').value;
  
  const historyList = document.getElementById('historyList');
  
  if (workHistory.length === 0) {
    historyList.innerHTML = '<div class="empty-state">No work history yet. Start tracking!</div>';
    return;
  }
  
  // Filter history based on selection
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const weekAgo = new Date(today);
  weekAgo.setDate(weekAgo.getDate() - 7);
  
  let filteredHistory = workHistory;
  
  if (filter === 'today') {
    filteredHistory = workHistory.filter(entry => new Date(entry.startTime) >= today);
  } else if (filter === 'yesterday') {
    filteredHistory = workHistory.filter(entry => {
      const entryDate = new Date(entry.startTime);
      return entryDate >= yesterday && entryDate < today;
    });
  } else if (filter === 'week') {
    filteredHistory = workHistory.filter(entry => new Date(entry.startTime) >= weekAgo);
  }
  
  if (filteredHistory.length === 0) {
    historyList.innerHTML = '<div class="empty-state">No work history for this period</div>';
    return;
  }
  
  // Sort by most recent first
  filteredHistory.sort((a, b) => new Date(b.startTime) - new Date(a.startTime));
  
  historyList.innerHTML = '';
  
  filteredHistory.forEach(entry => {
    const startTime = new Date(entry.startTime);
    const minutes = Math.floor(entry.duration / 60);
    const seconds = entry.duration % 60;
    
    const historyDiv = document.createElement('div');
    historyDiv.className = 'history-item';
    historyDiv.innerHTML = `
      <div class="history-time">
        ${startTime.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
        <span class="time-badge">${entry.timeOfDay}</span>
      </div>
      <div class="history-project">
        ${escapeHtml(entry.projectName)} 
        <span style="color: #999;">• ${escapeHtml(entry.category)}</span>
      </div>
      <div class="history-duration">
        ${minutes}m ${seconds}s
      </div>
    `;
    
    historyList.appendChild(historyDiv);
  });
}

// Load analytics
async function loadAnalytics() {
  const result = await chrome.storage.local.get(['workHistory', 'projects']);
  const workHistory = result.workHistory || [];
  const projects = result.projects || [];
  
  // Category breakdown
  const categoryData = {};
  const timeOfDayData = {
    'Morning': 0,
    'Afternoon': 0,
    'Evening': 0,
    'Night': 0
  };
  
  workHistory.forEach(entry => {
    // Category totals
    if (!categoryData[entry.category]) {
      categoryData[entry.category] = 0;
    }
    categoryData[entry.category] += entry.duration;
    
    // Time of day totals
    timeOfDayData[entry.timeOfDay] += entry.duration;
  });
  
  // Display category breakdown
  const categoryDiv = document.getElementById('categoryBreakdown');
  if (Object.keys(categoryData).length === 0) {
    categoryDiv.innerHTML = '<div class="empty-state">No data yet</div>';
  } else {
    categoryDiv.innerHTML = '';
    Object.entries(categoryData)
      .sort((a, b) => b[1] - a[1])
      .forEach(([category, seconds]) => {
        const hours = (seconds / 3600).toFixed(1);
        const div = document.createElement('div');
        div.className = 'category-item';
        div.innerHTML = `
          <span class="category-name">${escapeHtml(category)}</span>
          <span class="category-time">${hours} hours</span>
        `;
        categoryDiv.appendChild(div);
      });
  }
  
  // Display time of day breakdown
  const timeDiv = document.getElementById('timeOfDayBreakdown');
  timeDiv.innerHTML = '';
  Object.entries(timeOfDayData)
    .sort((a, b) => b[1] - a[1])
    .forEach(([timeOfDay, seconds]) => {
      const hours = (seconds / 3600).toFixed(1);
      if (seconds > 0) {
        const div = document.createElement('div');
        div.className = 'time-item';
        div.innerHTML = `
          <span class="time-name">${timeOfDay}</span>
          <span class="time-hours">${hours} hours</span>
        `;
        timeDiv.appendChild(div);
      }
    });
  
  if (timeDiv.innerHTML === '') {
    timeDiv.innerHTML = '<div class="empty-state">No data yet</div>';
  }
}

// Escape HTML to prevent XSS
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}