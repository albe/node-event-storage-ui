This is an admin dashboard for inspecting a running [node-event-storage](https://github.com/albe/node-event-storage) on the same machine. It is built using [React Router](https://reactrouter.com/) with modern React. It follows the light or dark theme of the system, which can be overridden in the sidebar.

## Screenshots

### Dashboard

![Dashboard](https://raw.githubusercontent.com/albe/node-event-storage-ui/main/public/screenshots/dashboard.png)

### Event Stream

![Event Stream](https://raw.githubusercontent.com/albe/node-event-storage-ui/main/public/screenshots/event-stream.png)

### Query

![Query](https://raw.githubusercontent.com/albe/node-event-storage-ui/main/public/screenshots/query-page.png)

### Query Matcher

![Query Matcher](https://raw.githubusercontent.com/albe/node-event-storage-ui/main/public/screenshots/query-matcher.png)

### Event commit

![Commit Events](https://raw.githubusercontent.com/albe/node-event-storage-ui/main/public/screenshots/write-events-filled.png)

### Consumers (create and list)

![Consumers](https://raw.githubusercontent.com/albe/node-event-storage-ui/main/public/screenshots/consumers-preview-executed.png)

### Consumer Browser

![Consumer Browser](https://raw.githubusercontent.com/albe/node-event-storage-ui/main/public/screenshots/consumers-list.png)

### Consumer Detail

![Consumer Detail](https://raw.githubusercontent.com/albe/node-event-storage-ui/main/public/screenshots/consumers-detail.png)

### Event commit/write

```
git clone https://github.com/albe/node-event-storage-ui.git
cd node-event-storage-ui
npm install
npm run dev
```

or

```
npm run build && npm start
```
for creating a production build and running it. Make sure the webserver is not reachable from the public internet though.

## Prebuilt npm package

The published npm package includes a prebuilt `build/` directory, so another project can install it and start the UI without rebuilding first:

```bash
npm install event-storage-ui
npx event-storage-ui
```

You can point the UI to a custom config file path:

```bash
npx event-storage-ui --config ./path/to/eventstore.config.json
```

or via environment variable:

```bash
EVENT_STORAGE_UI_CONFIG=./path/to/eventstore.config.json npx event-storage-ui
```

The config file is required. If the resolved config path does not exist, is not a file, or contains invalid JSON, startup fails immediately with an error.

To adjust the path to your local node-event-storage edit the `eventstore.config.json` file and adjust the `storeName` and `options.storageDirectory` JSON properties. When using `storesDirectory`, `options.streamsDirectory` selects the streams folder within each store directory; it must be a relative path and defaults to `streams`.

You can also protect the UI with HTTP Basic Auth by setting `basicAuth.username` and `basicAuth.password`. If either value is empty, Basic Auth is disabled.
**WARNING:** Never expose Basic Auth over plain HTTP in untrusted networks; use HTTPS (or a trusted private network only), because credentials are sent with every request and can be intercepted.
Configuration is loaded at server startup, so restart the app after changing `eventstore.config.json`.

```json
{
  "storeName": "eventstore",
  "storesDirectory": null,
  "options": {
    "streamsDirectory": "streams"
  },
  "basicAuth": {
    "username": "admin",
    "password": "change-me"
  }
}
```

## Cypress test suites

- Functional tests (used in PR CI): `npm run cypress:functional`
- Screenshot tests (README images only, includes automatic sync): `npm run cypress:screenshots:readme`
- Manual sync only (optional): `npm run screenshots:sync`
