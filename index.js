// index.js
import express from 'express';

const app = express();
const PORT = process.env.PORT || 3001;

// Put these in ENV in real life
const API_KEY =
  process.env.GOOGLE_API_KEY || 'AIzaSyDWoZ3F_EDezBL8sH7crg2cAFT0ePBrs0I'; // ← replace with your key or use env
const SPREADSHEET_ID =
  process.env.GOOGLE_SHEET_ID || '1DhEmdEuAV-WAOseZp0n1kk1jSXerIdMZezuz4H9LvVU';
const RANGE = 'Sheet1!A1:E100'; // adjust to your sheet

// ---- Transform rows -> desired JSON (GROUPED BY DocPurpose) ----
function transformWorkflow(rows) {
  if (!rows || rows.length < 2) {
    throw new Error('Sheet has no data');
  }

  const header = rows[0];

  const colIndex = (name) => {
    const idx = header.indexOf(name);
    if (idx === -1) throw new Error(`Column "${name}" not found in header`);
    return idx;
  };

  const docPurposeCol = colIndex('DocPurpose');
  const stepCol = colIndex('Steps');
  const approvalCol = colIndex('Approval');
  const fileUploadCol = colIndex('FileUpload');
  const deptCol = colIndex('DepartmentId');

  const toBool = (v) => String(v || '').trim().toLowerCase() === 'yes';

  // Group rows by DocPurpose
  const groups = {};

  rows.slice(1).forEach((r) => {
    const docPurpose = r[docPurposeCol];
    const step = r[stepCol];

    // skip empty rows
    if (!docPurpose || !step) return;

    if (!groups[docPurpose]) {
      groups[docPurpose] = {
        docPurpose,
        steps: [],
      };
    }

    groups[docPurpose].steps.push({
      step: Number(r[stepCol]),
      approval: toBool(r[approvalCol]),
      department: Number(r[deptCol]),
      fileUpload: toBool(r[fileUploadCol]),
    });
  });

  // Return an array of { docPurpose, steps }
  return Object.values(groups);
}

// ---- Fetch sheet using API key (no OAuth) ----
async function fetchWorkflow() {
  const url = new URL(
    `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}/values/${encodeURIComponent(
      RANGE
    )}`
  );
  url.searchParams.set('key', API_KEY);

  const res = await fetch(url);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Sheets API error ${res.status}: ${text}`);
  }

  const data = await res.json();
  const rows = data.values || [];
  return transformWorkflow(rows);
}

// ---- Express routes ----

app.get('/workflow', async (req, res) => {
  try {
    const wf = await fetchWorkflow(); // ← returns an ARRAY now
    res.json(wf);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/', (req, res) => {
  res.json({ ok: true, message: 'Doc workflow API is running.' });
});

app.listen(PORT, async () => {
  console.log(`Server running at http://localhost:${PORT}`);
  try {
    const wf = await fetchWorkflow();
    console.log('Sample workflow:', JSON.stringify(wf, null, 2));
  } catch (err) {
    console.error('Startup fetch failed:', err.message);
  }
});
