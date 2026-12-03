# Claude Certification Workbench

## Run locally

Use Node.js 22.13 or newer.

```sh
npm install
npm run dev
```

The dev command starts the Vite frontend and the local API backend together. The backend uses Node's built-in SQLite support and writes the database to `runtime/claude-cert-workbench.sqlite`.

For a production-style local run:

```sh
npm run build
npm start
```

The backend serves the built frontend and API at `http://127.0.0.1:4179`. Set `APP_DATA_DIR` to change the directory where the SQLite database is stored.

Attempt history and active exams are stored on this machine. They are not synced to another browser or device. Use the app's JSON export to create a portable backup.
