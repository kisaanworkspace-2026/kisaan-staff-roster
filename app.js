/**
 * KISAAN OS - SHIFT ROSTER DISPATCH
 * Architecture: State-Driven Board View with Multi-Staff Tokens
 */

let state = {
  date: '',
  staffList: [],
  lineList: [],
  dutyList: [],
  settings: {},
  // Structure: { [lineName]: [ { id, time, duty, staff: [name1, name2] } ] }
  lines: {}
};

let latestPdf = null;

function getApiUrl() {
  const url = (window.APP_CONFIG && window.APP_CONFIG.GAS_WEB_APP_URL) ? window.APP_CONFIG.GAS_WEB_APP_URL.trim() : '';
  if (!url || url.includes('YOUR_DEPLOYMENT_ID')) {
    alert('Please paste your Google Apps Script Web App URL into config.js to connect.');
    return null;
  }
  return url;
}

window.onload = function() {
  const apiUrl = getApiUrl();
  if (!apiUrl) return;

  setSyncState(true, 'Connecting to Sheet...');
  fetch(apiUrl + '?action=getInitialData')
    .then(r => r.json())
    .then(data => {
      if (data.error) throw new Error(data.error);

      state.staffList = data.staffList || [];
      state.lineList = data.lineList || [];
      state.dutyList = data.dutyList || [];
      state.settings = data.settings || {};
      state.date = data.defaultDate || new Date().toISOString().split('T')[0];

      document.getElementById('rosterDate').value = state.date;
      if (state.settings.COMPANY_NAME) {
        document.getElementById('appHeaderTitle').innerHTML = `${escapeHtml(state.settings.COMPANY_NAME)} <span class="version-pill">ENTERPRISE</span>`;
      }
      if (state.settings.SUB_TITLE) {
        document.getElementById('appHeaderSubtitle').textContent = state.settings.SUB_TITLE;
      }

      populateDutyDatalist(state.dutyList);
      setSyncState(false, 'Live Synchronized');

      // Initialize default stations
      state.lineList.forEach(lineName => {
        if (!state.lines[lineName]) state.lines[lineName] = [];
      });

      loadSavedForDate();
    })
    .catch(err => {
      setSyncState(false, 'Sync Offline');
      alert('Error connecting to database: ' + err.message);
    });

  document.getElementById('rosterDate').addEventListener('change', function(e) {
    state.date = e.target.value;
  });
};

function setSyncState(isLoading, text) {
  const badge = document.getElementById('syncText');
  const dot = document.querySelector('.sync-dot');
  if (badge) badge.textContent = text;
  if (dot) {
    dot.style.background = isLoading ? '#f59e0b' : '#10b981';
    dot.style.boxShadow = isLoading ? '0 0 8px #f59e0b' : '0 0 8px #10b981';
  }
}

function populateDutyDatalist(duties) {
  const dl = document.getElementById('dutyOptions');
  dl.innerHTML = '';
  duties.forEach(d => {
    const opt = document.createElement('option');
    opt.value = d;
    dl.appendChild(opt);
  });
}

// --- BOARD RENDERING ---

function renderBoard() {
  const container = document.getElementById('stationsContainer');
  container.innerHTML = '';

  const lineNames = Object.keys(state.lines);

  lineNames.forEach(lineName => {
    const slots = state.lines[lineName] || [];
    let totalOperatorsInLine = 0;
    slots.forEach(s => totalOperatorsInLine += s.staff.length);

    const card = document.createElement('div');
    card.className = 'line-card';
    card.id = `line-card-${sanitizeId(lineName)}`;

    // Header
    card.innerHTML = `
      <div class="line-header">
        <div class="line-title-wrapper">
          <div class="station-pill"></div>
          <h2>${escapeHtml(lineName)}</h2>
        </div>
        <div class="line-stats">
          <span>${slots.length} Slots</span> • <span>${totalOperatorsInLine} Operators</span>
        </div>
      </div>
      <div class="slot-list" id="slots-for-${sanitizeId(lineName)}"></div>
      <div style="padding: 0 16px;">
        <button class="add-slot-row-btn" onclick="addSlotToLine('${escapeAttr(lineName)}')">+ Add Time Slot to ${escapeHtml(lineName)}</button>
      </div>
    `;

    container.appendChild(card);

    const slotsContainer = card.querySelector(`#slots-for-${sanitizeId(lineName)}`);
    slots.forEach(slot => {
      slotsContainer.appendChild(createSlotElement(lineName, slot));
    });
  });

  updateFloorStats();
  auditConflicts();
}

function createSlotElement(lineName, slot) {
  const slotEl = document.createElement('div');
  slotEl.className = 'slot-item';
  slotEl.id = `slot-${slot.id}`;

  // Pills HTML
  const pillsHtml = slot.staff.map(name => `
    <span class="staff-pill">
      ${escapeHtml(name)}
      <span class="remove-pill" onclick="removeStaffFromSlot('${escapeAttr(lineName)}', '${slot.id}', '${escapeAttr(name)}')">&times;</span>
    </span>
  `).join('');

  // Dropdown for adding staff
  const staffOptions = state.staffList
    .filter(name => !slot.staff.includes(name))
    .map(name => `<option value="${escapeAttr(name)}">${escapeHtml(name)}</option>`)
    .join('');

  slotEl.innerHTML = `
    <div class="slot-time-col">
      <label>Start Time</label>
      <input type="time" value="${escapeAttr(slot.time)}" onchange="updateSlotTime('${escapeAttr(lineName)}', '${slot.id}', this.value)">
    </div>
    <div class="slot-duty-col">
      <label>Assigned Task / Duty</label>
      <input type="text" list="dutyOptions" placeholder="e.g. Pasteurization" value="${escapeAttr(slot.duty)}" onchange="updateSlotDuty('${escapeAttr(lineName)}', '${slot.id}', this.value)">
    </div>
    <div class="staff-assignment-col">
      <label>Assigned Staff (${slot.staff.length})</label>
      <div class="pill-container">
        ${pillsHtml}
        <select class="staff-add-select" onchange="addStaffToSlot('${escapeAttr(lineName)}', '${slot.id}', this.value); this.value='';">
          <option value="" disabled selected>+ Add Staff...</option>
          ${staffOptions}
        </select>
      </div>
    </div>
    <div>
      <button class="delete-slot-btn" title="Delete Slot" onclick="deleteSlot('${escapeAttr(lineName)}', '${slot.id}')">&#x1F5D1;</button>
    </div>
  `;

  return slotEl;
}

// --- STATE MUTATIONS ---

function addSlotToLine(lineName, initialData = {}) {
  const newSlot = {
    id: 's_' + Math.random().toString(36).substr(2, 9),
    time: initialData.time || '05:00',
    duty: initialData.duty || '',
    staff: initialData.staff ? (Array.isArray(initialData.staff) ? initialData.staff : [initialData.staff]) : []
  };
  if (!state.lines[lineName]) state.lines[lineName] = [];
  state.lines[lineName].push(newSlot);
  renderBoard();
}

function deleteSlot(lineName, slotId) {
  state.lines[lineName] = state.lines[lineName].filter(s => s.id !== slotId);
  renderBoard();
}

function updateSlotTime(lineName, slotId, timeVal) {
  const slot = state.lines[lineName].find(s => s.id === slotId);
  if (slot) slot.time = timeVal;
  auditConflicts();
}

function updateSlotDuty(lineName, slotId, dutyVal) {
  const slot = state.lines[lineName].find(s => s.id === slotId);
  if (slot) slot.duty = dutyVal;
}

function addStaffToSlot(lineName, slotId, staffName) {
  if (!staffName) return;
  const slot = state.lines[lineName].find(s => s.id === slotId);
  if (slot && !slot.staff.includes(staffName)) {
    slot.staff.push(staffName);
    renderBoard();
  }
}

function removeStaffFromSlot(lineName, slotId, staffName) {
  const slot = state.lines[lineName].find(s => s.id === slotId);
  if (slot) {
    slot.staff = slot.staff.filter(s => s !== staffName);
    renderBoard();
  }
}

function addNewLineCard() {
  const name = prompt('Enter New Production Line Name (e.g. Curd Packaging, Butter Line):');
  if (name && name.trim()) {
    const cleanName = name.trim();
    if (!state.lines[cleanName]) {
      state.lines[cleanName] = [];
      addSlotToLine(cleanName);
    }
  }
}

function updateFloorStats() {
  const allStaff = new Set();
  let lineCount = 0;

  Object.keys(state.lines).forEach(lineName => {
    const slots = state.lines[lineName] || [];
    if (slots.length > 0) lineCount++;
    slots.forEach(s => {
      s.staff.forEach(person => allStaff.add(person.toLowerCase()));
    });
  });

  document.getElementById('statStaffCount').textContent = allStaff.size;
  document.getElementById('statLineCount').textContent = lineCount;
}

// --- REAL TIME CONFLICT RADAR ---

function auditConflicts() {
  const scheduleIndex = {}; // staffName -> [ { line, time } ]
  const overlaps = [];

  Object.keys(state.lines).forEach(lineName => {
    (state.lines[lineName] || []).forEach(slot => {
      slot.staff.forEach(person => {
        const key = person.trim().toLowerCase();
        if (!scheduleIndex[key]) scheduleIndex[key] = [];
        scheduleIndex[key].push({ line: lineName, time: slot.time, staffName: person.trim() });
      });
    });
  });

  Object.keys(scheduleIndex).forEach(key => {
    const occurrences = scheduleIndex[key];
    const timeBuckets = {};
    occurrences.forEach(occ => {
      if (!timeBuckets[occ.time]) timeBuckets[occ.time] = [];
      timeBuckets[occ.time].push(occ.line);
    });

    Object.keys(timeBuckets).forEach(t => {
      if (timeBuckets[t].length > 1) {
        overlaps.push(`<strong>${occurrences[0].staffName}</strong> is assigned to multiple stations at <strong>${formatTime12Hr(t)}</strong> (${timeBuckets[t].join(' & ')})`);
      }
    });
  });

  const alertBox = document.getElementById('conflictAlert');
  if (overlaps.length > 0) {
    alertBox.style.display = 'block';
    alertBox.innerHTML = `⚡ <strong>Real-Time Schedule Notice:</strong><br>` + overlaps.map(o => `• ${o}`).join('<br>');
  } else {
    alertBox.style.display = 'none';
  }
}

// --- SAVE & PDF GENERATION ---

function submitRoster() {
  const dateStr = document.getElementById('rosterDate').value;
  const apiUrl = getApiUrl();
  if (!dateStr || !apiUrl) return;

  const flatEntries = [];
  Object.keys(state.lines).forEach(lineName => {
    (state.lines[lineName] || []).forEach(slot => {
      slot.staff.forEach(person => {
        flatEntries.push({
          line: lineName,
          time: slot.time,
          staff: person,
          duty: slot.duty || '-'
        });
      });
    });
  });

  if (flatEntries.length === 0) {
    alert('Please assign at least one staff member before saving.');
    return;
  }

  const btn = document.getElementById('saveRosterBtn');
  btn.disabled = true;
  btn.innerHTML = '<span>⏳ Processing A4 PDF...</span>';
  document.getElementById('resultCard').style.display = 'none';

  fetch(apiUrl, {
    method: 'POST',
    mode: 'cors',
    body: JSON.stringify({ date: dateStr, entries: flatEntries })
  })
    .then(r => r.json())
    .then(res => {
      btn.disabled = false;
      btn.innerHTML = '<span>📄 Save &amp; Generate A4 PDF</span>';
      if (res.error) throw new Error(res.error);

      latestPdf = res;
      document.getElementById('resultFileNotice').textContent = `Shift file ${res.fileName} successfully generated and stored in Drive.`;
      document.getElementById('driveFileLink').href = res.fileUrl;
      document.getElementById('driveFolderLink').href = res.folderUrl;
      document.getElementById('resultCard').style.display = 'block';
      document.getElementById('resultCard').scrollIntoView({ behavior: 'smooth' });
    })
    .catch(err => {
      btn.disabled = false;
      btn.innerHTML = '<span>📄 Save &amp; Generate A4 PDF</span>';
      alert('Failed to generate PDF: ' + err.message);
    });
}

function downloadLatestPdf() {
  if (!latestPdf || !latestPdf.pdfBase64) return;
  const byteChars = atob(latestPdf.pdfBase64);
  const byteNumbers = new Array(byteChars.length);
  for (let i = 0; i < byteChars.length; i++) {
    byteNumbers[i] = byteChars.charCodeAt(i);
  }
  const blob = new Blob([new Uint8Array(byteNumbers)], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = latestPdf.fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// --- DATA RESTORATION / LOAD ---

function loadSavedForDate() {
  const dateStr = document.getElementById('rosterDate').value;
  const apiUrl = getApiUrl();
  if (!dateStr || !apiUrl) return;

  setSyncState(true, 'Fetching roster data...');
  fetch(apiUrl + '?action=getRosterByDate&date=' + encodeURIComponent(dateStr))
    .then(r => r.json())
    .then(res => {
      setSyncState(false, 'Live Synchronized');
      populateStateFromRows(res.rows || []);
    })
    .catch(err => {
      setSyncState(false, 'Sync Offline');
      alert('Error fetching roster: ' + err.message);
    });
}

function copyPreviousDay() {
  const dateStr = document.getElementById('rosterDate').value;
  const apiUrl = getApiUrl();
  if (!dateStr || !apiUrl) return;

  setSyncState(true, 'Copying previous schedule...');
  fetch(apiUrl + '?action=getPreviousRoster&date=' + encodeURIComponent(dateStr))
    .then(r => r.json())
    .then(res => {
      setSyncState(false, 'Live Synchronized');
      if (!res.rows || res.rows.length === 0) {
        alert('No prior shift records found in the database.');
        return;
      }
      populateStateFromRows(res.rows);
      alert(`Copied prior schedule from ${res.foundDate} successfully.`);
    })
    .catch(err => {
      setSyncState(false, 'Sync Offline');
      alert('Error: ' + err.message);
    });
}

function populateStateFromRows(rows) {
  // Clear slots while retaining registered lines
  state.lines = {};
  state.lineList.forEach(l => state.lines[l] = []);

  if (!rows || rows.length === 0) {
    // Fill sample defaults if entirely empty
    if (state.lines['Paneer Line']) {
      state.lines['Paneer Line'].push({ id: 's_1', time: '05:00', duty: 'Milk Pasteurization & Vat Setup', staff: [] });
    }
    renderBoard();
    return;
  }

  // Aggregate rows by Line and (Time + Duty)
  rows.forEach(r => {
    const line = r.line.trim();
    if (!state.lines[line]) state.lines[line] = [];

    let existingSlot = state.lines[line].find(s => s.time === r.time.trim() && s.duty === r.duty.trim());
    if (!existingSlot) {
      existingSlot = {
        id: 's_' + Math.random().toString(36).substr(2, 9),
        time: r.time.trim(),
        duty: r.duty.trim(),
        staff: []
      };
      state.lines[line].push(existingSlot);
    }
    if (r.staff && !existingSlot.staff.includes(r.staff.trim())) {
      existingSlot.staff.push(r.staff.trim());
    }
  });

  renderBoard();
}

// --- UTILITIES ---

function formatTime12Hr(t24) {
  if (!t24 || !t24.includes(':')) return t24;
  const parts = t24.split(':');
  let h = parseInt(parts[0], 10);
  const m = parts[1];
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m} ${ampm}`;
}

function sanitizeId(str) {
  return String(str || '').replace(/[^a-zA-Z0-9]/g, '_');
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeAttr(str) {
  return String(str || '').replace(/"/g, '&quot;');
}
