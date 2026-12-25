/**
 * Google Apps Script Backend for India Directory CRUD App
 *
 * Setup:
 * 1. Open your Google Sheet -> Extensions -> Apps Script.
 * 2. Paste this code into Code.gs and save.
 * 3. Run `seedLocationsSheet` once from the editor to populate the "Locations" tab.
 * 4. Deploy -> New deployment -> Web app (Execute as: Me, Who has access: Anyone).
 */

const RECORDS_SHEET = 'Records';
const LOCATIONS_SHEET = 'Locations';

const RECORD_HEADERS = [
  'ID',
  'Name',
  'Contact No',
  'City',
  'Area',
  'Remarks',
  'Created At',
  'Updated At'
];

const LOCATION_HEADERS = ['City'];

// Free open-source dataset of Indian Cities
const INDIA_LOCATIONS_URL =
  'https://gist.githubusercontent.com/aakash4dev/f70974a0ce7506dada01019d21305746/raw';

/**
 * ONE-TIME SETUP FUNCTION:
 * Fetches Indian City data from a free public JSON dataset
 * and populates the "Locations" sheet tab.
 */
function seedLocationsSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(LOCATIONS_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(LOCATIONS_SHEET);
  } else {
    sheet.clearContents();
  }

  const response = UrlFetchApp.fetch(INDIA_LOCATIONS_URL, { muteHttpExceptions: true });
  if (response.getResponseCode() !== 200) {
    throw new Error('Failed to fetch locations dataset. HTTP ' + response.getResponseCode());
  }

  const rawData = JSON.parse(response.getContentText());
  const seen = new Set();
  const rows = [];

  rawData.forEach(function (item) {
    const city = (item.city || '').toString().trim();
    if (!city) return;

    const key = city.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      rows.push([city]);
    }
  });

  // Sort alphabetically
  rows.sort(function (a, b) {
    return a[0].localeCompare(b[0]);
  });

  sheet.getRange(1, 1, 1, LOCATION_HEADERS.length).setValues([LOCATION_HEADERS]);
  if (rows.length > 0) {
    sheet.getRange(2, 1, rows.length, LOCATION_HEADERS.length).setValues(rows);
  }
  sheet.setFrozenRows(1);

  // Also ensure the Records sheet exists with headers
  getOrCreateRecordsSheet_(ss);

  Logger.log('Seeded ' + rows.length + ' location rows into "' + LOCATIONS_SHEET + '".');
}

/**
 * Ensures the Records sheet exists with the expected header row.
 */
function getOrCreateRecordsSheet_(ss) {
  let sheet = ss.getSheetByName(RECORDS_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(RECORDS_SHEET);
    sheet.getRange(1, 1, 1, RECORD_HEADERS.length).setValues([RECORD_HEADERS]);
    sheet.setFrozenRows(1);
  } else if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, RECORD_HEADERS.length).setValues([RECORD_HEADERS]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/**
 * Handles GET requests.
 * ?action=init     -> returns both records and locations
 * ?action=records  -> returns records only
 * ?action=locations -> returns locations only
 */
function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) || 'init';
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (action === 'records') {
      return jsonResponse_({ ok: true, records: readRecords_(ss) });
    }
    if (action === 'locations') {
      return jsonResponse_({ ok: true, locations: readLocations_(ss) });
    }

    return jsonResponse_({
      ok: true,
      records: readRecords_(ss),
      locations: readLocations_(ss)
    });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message });
  }
}

/**
 * Handles POST requests for Create, Update, and Delete.
 * Expects JSON body sent as text/plain (to avoid CORS preflight in browsers).
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    const payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = payload.action;
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = getOrCreateRecordsSheet_(ss);

    if (action === 'create') {
      const record = createRecord_(sheet, payload.data || {});
      return jsonResponse_({ ok: true, record: record });
    }

    if (action === 'update') {
      const record = updateRecord_(sheet, payload.id, payload.data || {});
      return jsonResponse_({ ok: true, record: record });
    }

    if (action === 'delete') {
      deleteRecord_(sheet, payload.id);
      return jsonResponse_({ ok: true, id: payload.id });
    }

    return jsonResponse_({ ok: false, error: 'Unsupported action: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message });
  } finally {
    lock.releaseLock();
  }
}

function readRecords_(ss) {
  const sheet = getOrCreateRecordsSheet_(ss);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  const values = sheet.getRange(2, 1, lastRow - 1, RECORD_HEADERS.length).getValues();
  return values
    .filter(function (row) {
      return row[0] !== '';
    })
    .map(function (row) {
      return {
        id: String(row[0]),
        name: String(row[1]),
        contactNo: String(row[2]),
        city: String(row[3]),
        area: String(row[4]),
        remarks: String(row[5]),
        createdAt: String(row[6]),
        updatedAt: String(row[7])
      };
    });
}

function readLocations_(ss) {
  const sheet = ss.getSheetByName(LOCATIONS_SHEET);
  if (!sheet || sheet.getLastRow() < 2) return [];

  const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
  return values
    .map(function (row) {
      return String(row[0] || '').trim();
    })
    .filter(function (city) {
      return city !== '';
    });
}

function createRecord_(sheet, data) {
  const name = sanitize_(data.name);
  const contactNo = sanitize_(data.contactNo);
  const city = sanitize_(data.city);
  const area = sanitize_(data.area);
  const remarks = sanitize_(data.remarks);

  ensureNoDuplicate_(sheet, name, city, area, null);

  const now = new Date().toISOString();
  const id = Utilities.getUuid().slice(0, 8);
  const row = [id, name, contactNo, city, area, remarks, now, now];
  sheet.appendRow(row);
  return {
    id: id,
    name: name,
    contactNo: contactNo,
    city: city,
    area: area,
    remarks: remarks,
    createdAt: now,
    updatedAt: now
  };
}

function updateRecord_(sheet, id, data) {
  if (!id) throw new Error('Record ID is required for update.');
  const rowIndex = findRowById_(sheet, id);
  if (rowIndex === -1) throw new Error('Record not found: ' + id);

  const name = sanitize_(data.name);
  const contactNo = sanitize_(data.contactNo);
  const city = sanitize_(data.city);
  const area = sanitize_(data.area);
  const remarks = sanitize_(data.remarks);

  ensureNoDuplicate_(sheet, name, city, area, id);

  const existingCreatedAt = sheet.getRange(rowIndex, 7).getValue();
  const now = new Date().toISOString();
  const updated = [
    String(id),
    name,
    contactNo,
    city,
    area,
    remarks,
    existingCreatedAt ? String(existingCreatedAt) : now,
    now
  ];

  sheet.getRange(rowIndex, 1, 1, RECORD_HEADERS.length).setValues([updated]);
  return {
    id: updated[0],
    name: updated[1],
    contactNo: updated[2],
    city: updated[3],
    area: updated[4],
    remarks: updated[5],
    createdAt: updated[6],
    updatedAt: updated[7]
  };
}

function ensureNoDuplicate_(sheet, name, city, area, excludeId) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return;

  const targetName = normalizeKey_(name);
  const targetCity = normalizeKey_(city);
  const targetArea = normalizeKey_(area);

  // Columns 1..5: ID, Name, Contact No, City, Area
  const values = sheet.getRange(2, 1, lastRow - 1, 5).getValues();
  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    if (excludeId && String(row[0]) === String(excludeId)) continue;
    if (
      normalizeKey_(row[1]) === targetName &&
      normalizeKey_(row[3]) === targetCity &&
      normalizeKey_(row[4]) === targetArea
    ) {
      throw new Error(
        'Duplicate record: "' + name + '" in "' + city + '"' +
          (area ? ' (' + area + ')' : '') +
          ' already exists.'
      );
    }
  }
}

function normalizeKey_(val) {
  return sanitize_(val).toLowerCase();
}

function deleteRecord_(sheet, id) {
  if (!id) throw new Error('Record ID is required for delete.');
  const rowIndex = findRowById_(sheet, id);
  if (rowIndex === -1) throw new Error('Record not found: ' + id);
  sheet.deleteRow(rowIndex);
}

function findRowById_(sheet, id) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(id)) {
      return i + 2;
    }
  }
  return -1;
}

function sanitize_(val) {
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
