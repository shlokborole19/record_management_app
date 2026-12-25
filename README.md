# Directory Manager (Google Sheets + GitHub Pages)

A lightweight, 100% free CRUD web application using plain HTML/JS for the frontend and Google Sheets + Google Apps Script as the backend.

## Setup Instructions

### 1. Create the Google Sheet & Backend
1. Go to [Google Sheets](https://sheets.google.com) and create a new spreadsheet.
2. Open **Extensions → Apps Script**.
3. Delete any default code in `Code.gs`, paste the contents of [`Code.gs`](./Code.gs), and click **Save**.
4. In the top toolbar of the Apps Script editor, select **`seedLocationsSheet`** from the function dropdown and click **Run**.
   - Grant permissions when prompted (*Review permissions → Advanced → Go to project (unsafe) → Allow*).
   - This fetches Indian **City** data from a free public dataset and automatically populates the **`Locations`** tab (and creates the **`Records`** tab).
5. Click **Deploy → New deployment**:
   - **Select type:** Web app
   - **Execute as:** Me
   - **Who has access:** Anyone
6. Click **Deploy** and copy the **Web app URL** (`https://script.google.com/macros/s/.../exec`).

### 2. Connect & Host the Frontend
1. Open [`config.js`](./config.js) and paste your Web app URL into `SCRIPT_URL`:
   ```js
   window.APP_CONFIG = {
     SCRIPT_URL: 'https://script.google.com/macros/s/YOUR_ID/exec'
   };
   ```
2. Push `index.html` and `config.js` to a GitHub repository.
3. In your GitHub repo, go to **Settings → Pages**, choose **Deploy from a branch** (`main` / root), and save.
4. Share your GitHub Pages URL—anyone can now view, add, edit, and delete records.
