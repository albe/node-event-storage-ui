import path from 'node:path';
import fs from 'node:fs';
import EventStore from 'event-storage';
import { readConfigFile, resolveConfigPath } from './config.js';

const configPath = resolveConfigPath({ importMetaUrl: import.meta.url });
const cachedConfig = readConfigFile(configPath);
const configDirectory = path.dirname(configPath);

function readConfig() {

  return cachedConfig;
}

function resolveConfigRelativePath(configuredPath, fallbackPath = null) {
  if (!configuredPath) {
    return fallbackPath === null ? null : path.resolve(configDirectory, fallbackPath);
  }

  return path.isAbsolute(configuredPath)
    ? configuredPath
    : path.resolve(configDirectory, configuredPath);
}

export function listStores() {
  const config = readConfig();
  const storesDirectory = resolveStoresDirectory(config);
  if (!storesDirectory) return [];
  const streamsDirectory = resolveStreamsDirectory(config.options?.streamsDirectory);
  try {
    const entries = fs.readdirSync(storesDirectory, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isDirectory())
      .filter((entry) => {
        const indexPath = path.join(storesDirectory, entry.name, streamsDirectory, `${entry.name}.index`);
        try {
          return fs.statSync(indexPath).isFile();
        } catch {
          return false;
        }
      })
      .map((entry) => entry.name);
  } catch {
    return [];
  }
}

function resolveStoresDirectory(config) {
  return resolveConfigRelativePath(config.storesDirectory);
}

function resolveStreamsDirectory(streamsDirectory = 'streams') {
  if (streamsDirectory === null || streamsDirectory === '') {
    return 'streams';
  }

  if (typeof streamsDirectory !== 'string') {
    throw new TypeError('options.streamsDirectory must be a relative path.');
  }

  if (path.isAbsolute(streamsDirectory) || path.win32.isAbsolute(streamsDirectory)) {
    throw new Error('options.streamsDirectory must be a relative path.');
  }

  const segments = streamsDirectory.split(/[\\/]+/).filter(Boolean);
  if (segments.includes('..')) {
    throw new Error('options.streamsDirectory must stay within each store directory.');
  }

  return segments.length ? path.join(...segments) : '.';
}

function resolveStoreName(config, storeNameOverride) {
  const baseName = storeNameOverride || config.storeName || 'eventstore';
  if (config.storesDirectory) {
    const available = listStores();
    return available.includes(baseName) ? baseName : (available[0] || baseName);
  }

  return baseName;
}

function resolveStoreOptions(config, overrides = {}, storeName = resolveStoreName(config)) {
  const options = Object.assign({}, config.options, overrides);
  const storesDirectory = resolveStoresDirectory(config);
  options.storageDirectory = storesDirectory
    ? path.join(storesDirectory, storeName)
    : resolveConfigRelativePath(options.storageDirectory, './data');

  options.streamsDirectory = path.resolve(
    options.storageDirectory,
    resolveStreamsDirectory(options.streamsDirectory)
  );

  return options;
}

function getStoreCacheKey(storeName, options) {
  return `${options.storageDirectory}::${storeName}`;
}

function resolveStoreLockPath(config, storeNameOverride) {
  const storeName = resolveStoreName(config, storeNameOverride);
  const options = resolveStoreOptions(config, {}, storeName);
  return path.resolve(options.storageDirectory, `${storeName}.lock`);
}

/**
 * Returns the name of the store that is opened for the given override, or for the configuration without one.
 */
export function getActiveStoreName(storeNameOverride) {
  return resolveStoreName(readConfig(), storeNameOverride);
}

export function getStoreLockStatus(storeNameOverride) {
  const config = readConfig();
  return fs.existsSync(resolveStoreLockPath(config, storeNameOverride));
}

/**
 * Cached read-only EventStore instances, keyed by resolved store name.
 * Each instance stays open indefinitely; the FileWatcher inside ReadOnlyStorage
 * keeps it up to date when a writer appends new events or creates new streams.
 */
const readOnlyStoreCache = new Map();

export async function commitToEventStore(streamName, events, metadata, storeNameOverride) {
  const config = readConfig();
  const storeName = resolveStoreName(config, storeNameOverride);
  // Write stores are always created fresh and never cached.
  const options = resolveStoreOptions(config, { readOnly: false }, storeName);

  return new Promise((resolve, reject) => {
    const eventstore = new EventStore(storeName, options);
    eventstore.on('error', (err) => {
      reject(new Error('The store is locked by another process: ' + (err?.message || 'unknown error')));
    });
    eventstore.on('ready', () => {
      try {
        const eventsArray = Array.isArray(events) ? events : [events];
        eventstore.commit(streamName, eventsArray, metadata || undefined);
        eventstore.close();
        resolve({ success: true });
      } catch (err) {
        eventstore.close();
        reject(err);
      }
    });
  });
}

export default async function getEventStore(options, storeNameOverride) {
  const config = readConfig();
  const storeName = resolveStoreName(config, storeNameOverride);
  options = resolveStoreOptions(config, options, storeName);

  // Force ReadOnly if the store is locked by another process
  const isLocked = getStoreLockStatus(storeNameOverride);
  if (isLocked && options.readOnly !== true) {
    options.readOnly = true;
    console.warn(
      `[event-storage-ui] Store is locked by another process. Forcing readOnly mode.`
    );
  }

  if (options.readOnly !== true) {
    // Non-cached write store – callers are responsible for closing it.
    return new Promise((resolve) => {
      const eventstore = new EventStore(storeName, options);
      eventstore.on('ready', () => resolve({ eventstore }));
    });
  }

  // Read-only: return the cached Promise if available.
  const cacheKey = getStoreCacheKey(storeName, options);
  if (readOnlyStoreCache.has(cacheKey)) {
    return readOnlyStoreCache.get(cacheKey);
  }

  // Store the Promise synchronously before any await — Node.js is single-threaded,
  // so any concurrent cache miss will reuse this Promise instead of opening a second store.
  const storePromise = initEventStore(storeName, options).then(
    () => new Promise((resolve) => {
      const eventstore = new EventStore(storeName, options);
      eventstore.on('ready', () => resolve({ eventstore }));
    })
  );
  readOnlyStoreCache.set(cacheKey, storePromise);
  return storePromise;
}

export async function initEventStore(storeName, options) {
  try {
    console.time('initEventStore');
    await new Promise((resolve) => {
      const eventstore = new EventStore(storeName, Object.assign({}, options, { readOnly: false }));
      let isCleanedUp = false;

      const cleanup = () => {
        if (!isCleanedUp) {
          isCleanedUp = true;
          eventstore.close();
        }
        resolve();
      };

      eventstore.on('error', () => {
        cleanup();
      });

      eventstore.on('ready', () => {
        try {
          if (eventstore.length > 0) {
            cleanup();
            return;
          }

          eventstore.commit('foo-bar', [{ some: 'foo' }, { some: 'bar' }]);
          const requestMonths = [1, 2, 3, 4, 5, 6];
          const requestMethods = ['GET', 'POST', 'PUT', 'DELETE'];
          const requestStatusCodes = [200, 201, 204, 400, 401, 404, 500];
          let requestId = 1;

          for (const month of requestMonths) {
            const monthSegment = String(month).padStart(2, '0');
            const streamName = `requests/2026/${monthSegment}`;
            const monthStart = new Date(Date.UTC(2026, month - 1, 1, 0, 0, 0, 0)).getTime();

            for (let i = 0; i < 40; i++) {
              const timestamp = monthStart + i * 1000 * 3600 * 8;
              const statusCode = requestStatusCodes[(requestId + i) % requestStatusCodes.length];
              eventstore.commit(
                streamName,
                [
                  {
                    type: 'Request',
                    ip: `123.231.132.${(requestId % 200) + 20}`,
                    id: requestId,
                    method: requestMethods[requestId % requestMethods.length],
                    path: `/api/v1/resource/${(requestId % 25) + 1}`,
                    statusCode,
                    headers: {
                      'User-Agent': [
                        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.77 Safari/537.36'
                      ]
                    },
                    body: ''
                  }
                ],
                { correlationId: 5000 + requestId, committedAt: timestamp }
              );
              requestId++;
            }
          }

          // ...existing code...
          eventstore.commit(
            'users',
            [
              {
                type: 'UserRegistered',
                username: 'admin',
                userId: 1,
                registeredAt: '2021-06-07T15:30:18.237Z'
              }
            ],
            { correlationId: 1234, source: 'ip-1' }
          );
          eventstore.commit(
            'users',
            [
              {
                type: 'UserRegistered',
                username: 'a.berl',
                userId: 2,
                registeredAt: new Date().toISOString()
              }
            ],
            { correlationId: 1235, source: 'ip-2' }
          );
          eventstore.commit('users', [{ type: 'UserConfirmed', userId: 1 }], { correlationId: 1234 });
          eventstore.commit(
            'users',
            [
              {
                type: 'UserRightsGranted',
                userId: 1,
                roles: ['Admin', 'User']
              }
            ],
            { correlationId: 1234 }
          );
          const actions = ['LoggedIn', 'UserEdited', 'EmailChanged', 'FileDownloaded'];
          const userActionStart = new Date(Date.UTC(2026, 0, 1, 0, 0, 0, 0)).getTime();
          for (let i = 0; i < 180; i++) {
            const timestamp = userActionStart + i * 1000 * 900 + Math.floor(Math.random() * 1000 * 900);
            eventstore.commit(
              'user-actions',
              [
                {
                  type: actions[Math.floor(Math.random() * actions.length)],
                  at: new Date(timestamp).toISOString(),
                  userId: 1
                }
              ],
              { committedAt: timestamp }
            );
          }

          cleanup();
        } catch (err) {
          // Fehler im ready-Handler wird geloggt, aber nicht propagiert
          // Der cleanup-Aufruf stellt sicher, dass der Lock freigegeben wird
          console.error('[initEventStore] Error during seed data creation:', err);
          cleanup();
        }
      });
    });
  } catch {
    // Fehler bereits durch cleanup-Logik gehandhabt
  } finally {
    console.timeEnd('initEventStore');
  }
}
