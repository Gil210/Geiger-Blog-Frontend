# Geigerblog frontend

The frontend is served independently from the Blog API project and defaults to the API at `http://127.0.0.1:2500`.
It supports blog post management, account settings, and reading, posting, and deleting comments through the API.

## Run locally

From this folder, run:

```powershell
npm start
```

Open <http://127.0.0.1:3000>. Start the Blog API separately on port 2500. To use a different API URL, open **Sign in → Connection settings**, enter the API base URL, then choose **Save & reconnect**. The choice is saved in this browser; clearing the field restores the default.

To choose a different frontend port, set `PORT` before running `npm start`.