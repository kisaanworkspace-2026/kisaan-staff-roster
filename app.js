let appConfig = { staffList: [], lineList: [], dutyList: [], settings: {} };
let latestPdf = null;

function getApiUrl() {
  const url = (window.APP_CONFIG && window.APP_CONFIG.GAS_WEB_APP_URL) ? window.APP_CONFIG.GAS_WEB_APP_URL.trim() : '';
  if (!url || url.includes('YOUR_DEPLOYMENT_ID')) {
    alert('Please paste your Google Apps Script Web App URL into config.js before using the app.');
    return null;
  }
  return url;
}

window.onload = function() {
  const apiUrl = getApiUrl();
  if (!apiUrl) return;

  setLoading(true, 'Loading data from Google Sheet...');
  fetch(apiUrl + '?action=getInitialData')
    .then(res => res.json())
    .then(data => {
      if (data.error) throw new Error(data.error);
      appConfig = data;
      document.getElementById('rosterDate').value = data.defaultDate;
      if (data.settings && data.settings.COMPANY_NAME) {
        document.getElementById('appTitle').textContent = data.settings.COMPANY_NAME + ' Roster';
      }
      populateDatalist('lineOptions', data.lineList);
      populateDatalist('staffOptions', data.staffList);
      populateDatalist('dutyOptions', data.dutyList);
      setLoading(false);
      loadSavedForDate();
    })
    .catch(err => {
      setLoading(false);
      alert('Error connecting to Google Sheet: ' + err.message);
    });
};

function populateDatalist(id, items) {
  const dl = document.getElementById(id);
  dl.innerHTML = '';
  (items || []).forEach(val => {
    const opt = document.createElement('option');
    opt.value = val;
    dl.appendChild(opt);
  });
}

function setLoading(isLoading, msg) {
  const el = document.getElementById('statusBadge');
  const btn = document.getElementById('generateBtn');
  if (el) {
    el.style.display = isLoading ? 'inline-block' : 'none';
    if (msg) el.textContent = msg;
  }
  if (btn) btn.disabled = isLoading;
}

function addRow(data = {}) {
  const container = document.getElementById('rowsContainer');
  const row = document.createElement('div');
  row.className = 'roster-row';
  row.innerHTML = `
    <div>
      <input type="text" list="lineOptions" class="inp-line" placeholder="e.g. Paneer Line" value="${escapeAttr(data.line || '')}">
    </div>
    <div>
      <input type="time" class="inp-time" value="${escapeAttr(data.time || '05:00')}" onchange="checkConflicts()">
    </div>
    <div>
      <input type="text" list="staffOptions" class="inp-staff" placeholder="Select or type name" value="${escapeAttr(data.staff || '')}" onchange="checkConflicts()">
    </div>
    <div class="duty-col">
      <input type="text" list="dutyOptions" class="inp-duty" placeholder="e.g. Milk Pasteurization / Packing" value="${escapeAttr(data.duty || '')}">
    </div>
    <div>
      <button type="button" class="btn btn-danger" title="Remove row" onclick="removeRow(this)">&times;</button>
    </div>
  `;
  container.appendChild(row);
  checkConflicts();
}

function removeRow(btn) {
  btn.closest('.roster-row').remove();
  checkConflicts();
}

function escapeAttr(val) {
  return String(val || '').replace(/"/g, '&quot;');
}

function renderRows(rows) {
  const container = document.getElementById('rowsContainer');
  container.innerHTML = '';
  if (!rows || rows.length === 0) {
    addRow({ line: (appConfig.lineList && appConfig.lineList[0]) || 'Paneer Line', time: '05:00' });
  } else {
    rows.forEach(r => addRow(r));
  }
}

function loadSavedForDate() {
  const dateStr = document.getElementById('rosterDate').value;
  const apiUrl = getApiUrl();
  if (!dateStr || !apiUrl) return;

  setLoading(true, 'Checking saved roster...');
  fetch(apiUrl + '?action=getRosterByDate&date=' + encodeURIComponent(dateStr))
    .then(res => res.json())
    .then(res => {
      setLoading(false);
      renderRows(res.rows || []);
    })
    .catch(err => {
      setLoading(false);
      alert('Error fetching roster: ' + err.message);
    });
}

function copyPreviousDay() {
  const dateStr = document.getElementById('rosterDate').value;
  const apiUrl = getApiUrl();
  if (!dateStr || !apiUrl) return;

  setLoading(true, 'Copying previous shift...');
  fetch(apiUrl + '?action=getPreviousRoster&date=' + encodeURIComponent(dateStr))
    .then(res => res.json())
    .then(res => {
      setLoading(false);
      if (!res.rows || res.rows.length === 0) {
        alert('No previous shift roster found in the sheet yet.');
        return;
      }
      renderRows(res.rows);
      alert('Copied ' + res.rows.length + ' assignments from ' + res.foundDate);
    })
    .catch(err => {
      setLoading(false);
      alert('Error: ' + err.message);
    });
}

function checkConflicts() {
  const rowEls = document.querySelectorAll('.roster-row');
  const seen = {};
  const duplicates = new Set();

  rowEls.forEach(el => {
    el.classList.remove('conflict');
    const staff = el.querySelector('.inp-staff').value.trim();
    const time = el.querySelector('.inp-time').value.trim();
    if (staff && time) {
      const key = staff.toLowerCase() + '@' + time;
      if (seen[key]) {
        duplicates.add(staff + ' at ' + time);
      } else {
        seen[key] = true;
      }
    }
  });

  const banner = document.getElementById('conflictBanner');
  if (duplicates.size > 0) {
    rowEls.forEach(el => {
      const staff = el.querySelector('.inp-staff').value.trim();
      const time = el.querySelector('.inp-time').value.trim();
      if (duplicates.has(staff + ' at ' + time)) {
        el.classList.add('conflict');
      }
    });
    banner.style.display = 'block';
    banner.innerHTML = '<strong>Double-Duty Notice:</strong> Same start time assigned on multiple lines for: ' + Array.from(duplicates).join(', ');
  } else {
    banner.style.display = 'none';
  }
}

function submitRoster() {
  const dateStr = document.getElementById('rosterDate').value;
  const apiUrl = getApiUrl();
  if (!dateStr || !apiUrl) return;

  const entries = [];
  document.querySelectorAll('.roster-row').forEach(el => {
    const line = el.querySelector('.inp-line').value.trim();
    const time = el.querySelector('.inp-time').value.trim();
    const staff = el.querySelector('.inp-staff').value.trim();
    const duty = el.querySelector('.inp-duty').value.trim();
    if (line && time && staff) {
      entries.push({ line, time, staff, duty });
    }
  });

  if (entries.length === 0) {
    alert('Please fill in at least one row with Line, Start Time, and Staff Member.');
    return;
  }

  setLoading(true, 'Saving & creating A4 PDF...');
  document.getElementById('resultBox').style.display = 'none';

  fetch(apiUrl, {
    method: 'POST',
    mode: 'cors',
    body: JSON.stringify({ date: dateStr, entries: entries })
  })
    .then(res => res.json())
    .then(res => {
      setLoading(false);
      if (res.error) throw new Error(res.error);
      latestPdf = res;
      document.getElementById('resultText').textContent = 'File ' + res.fileName + ' saved in Google Drive folder.';
      document.getElementById('driveFileLink').href = res.fileUrl;
      document.getElementById('driveFolderLink').href = res.folderUrl;
      document.getElementById('resultBox').style.display = 'block';
    })
    .catch(err => {
      setLoading(false);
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
