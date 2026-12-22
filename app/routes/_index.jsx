import { useEffect, useState } from 'react';
import { Link, useLoaderData, useNavigate, useRevalidator } from 'react-router';
import getEventStore from '../../eventstore';
import { listConsumers } from '../consumers.server';
import Chart, { Legend } from '../components/chart';
import Meter from '../components/meter';
import PageHeader from '../components/page-header';
import TimeAgo from '../components/time-ago';
import useHydrated from '../hooks/hydrated';
import useStoreLink from '../hooks/store';
import useSysinfo from '../hooks/sysinfo';
import { countPerTimeSlice } from '../../helpers/activity';
import { formatBytes, formatNumber, pluralize } from '../../helpers/format';

const RECENT_EVENTS = 6;
const ACTIVITY_EVENTS = 50;
const ACTIVITY_SLICES = 20;
const REFRESH_INTERVAL_MS = 5000;
const SAMPLE_INTERVAL_SECONDS = 5;

export const meta = () => [{ title: 'Dashboard · event-storage' }];

/** Returns the newest events of a stream, newest first. */
function readNewestEvents(eventstore, streamName, amount) {
  const stream = eventstore.getEventStream(streamName);
  const length = stream === false ? 0 : eventstore.getStreamVersion(streamName);
  const events = [];
  if (length > 0) {
    stream
      .from(length)
      .backwards(amount)
      .forEach((payload, metadata, stream) => events.push({ payload, metadata, stream }));
  }
  return events;
}

export async function loader({ request }) {
  const { searchParams } = new URL(request.url);
  const storeName = searchParams.get('store') || undefined;
  const activityStream = searchParams.get('activity') || '_all';
  const { eventstore } = await getEventStore({ readOnly: true }, storeName);
  const consumers = await listConsumers(storeName);

  return {
    storageDirectory: eventstore.storageDirectory,
    streamNames: Object.keys(eventstore.streams).sort(),
    eventsCount: eventstore.length,
    consumersCount: consumers.length,
    consumersBehind: consumers.filter(({ position, streamLength }) => position !== null && position < streamLength).length,
    recentEvents: readNewestEvents(eventstore, '_all', RECENT_EVENTS).map(({ payload, metadata, stream }) => ({
      stream,
      type: typeof payload?.type === 'string' ? payload.type : null,
      version: metadata.streamVersion,
      committedAt: metadata.committedAt
    })),
    activityStream,
    activity: countPerTimeSlice(
      readNewestEvents(eventstore, activityStream, ACTIVITY_EVENTS).map(({ metadata }) => metadata.committedAt),
      ACTIVITY_SLICES
    )
  };
}

function normalizePath(path) {
  return (path ?? '').replace(/\\+/g, '/').replace(/\/+$/, '').toLowerCase();
}

/** Returns the file system with the longest mount path that contains the storage directory. */
function findStorageMount(fileSystems, storageDirectory) {
  const directory = `${normalizePath(storageDirectory)}/`;
  return (fileSystems ?? [])
    .filter(({ mount }) => typeof mount === 'string' && directory.startsWith(`${normalizePath(mount)}/`))
    .sort((a, b) => b.mount.length - a.mount.length)[0];
}

const activityDate = { month: 'short', day: 'numeric' };
const activityTime = { hour: '2-digit', minute: '2-digit' };

function ActivityCard({ activity, activityStream, streamNames }) {
  const hydrated = useHydrated();
  const navigate = useNavigate();
  const storeLink = useStoreLink();
  const events = activity.reduce((sum, { count }) => sum + count, 0);
  const spansDays = activity.length > 0 && activity.at(-1).start - activity[0].start > 24 * 3600 * 1000;
  // The locale and timezone are only known in the browser.
  const format = hydrated && new Intl.DateTimeFormat(undefined, spansDays ? { ...activityDate, ...activityTime } : activityTime);

  return (
    <section className="card card--fill">
      <div className="card__head">
        <h2>Commit activity</h2>
        <select
          className="select select--inline"
          aria-label="Stream"
          value={activityStream}
          onChange={(event) =>
            navigate(storeLink('/', { activity: event.target.value }), { replace: true, preventScrollReset: true })
          }
        >
          {streamNames.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <div className="card__body">
        {activity.length === 0 ? (
          <div className="empty">No events committed yet</div>
        ) : (
          <Chart
            type="bar"
            tall
            title="Number of events per time slice"
            labels={activity.map(({ start }) => (format ? format.format(start) : ''))}
            series={[{ label: 'events', data: activity.map(({ count }) => count) }]}
            format={(value) => (Number.isInteger(value) ? formatNumber(value) : '')}
          />
        )}
      </div>
      <div className="card__foot">Last {pluralize(events, 'event')} by commit time</div>
    </section>
  );
}

function RecentEventsCard({ events }) {
  const storeLink = useStoreLink();

  return (
    <section className="card">
      <div className="card__head">
        <h2>Latest events</h2>
        <Link to={storeLink('/streams/_all')}>View all</Link>
      </div>
      {events.length === 0 ? (
        <div className="empty">No events committed yet</div>
      ) : (
        <ul className="feed">
          {events.map(({ stream, type, version, committedAt }) => (
            <li key={`${stream}@${version}`}>
              <Link to={storeLink(`/streams/${encodeURIComponent(stream)}`)}>
                <span>
                  <strong>{type ?? 'Event'}</strong>
                </span>
                <span className="muted">
                  <TimeAgo value={committedAt} />
                </span>
                <span className="muted">
                  {stream} · version {version}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function sampleLabels(samples) {
  return samples.map((_, index) => {
    const age = (samples.length - 1 - index) * SAMPLE_INTERVAL_SECONDS;
    return age === 0 ? 'now' : `-${age}s`;
  });
}

function SystemCard({ title, reading, toolbar, note, children }) {
  return (
    <section className="card">
      <div className="card__head">
        <h2>{title}</h2>
        {toolbar ?? <span className="reading num">{reading}</span>}
      </div>
      <div className="card__body stack">{children}</div>
      <div className="card__foot">{note}</div>
    </section>
  );
}

const formatPercent = (value) => `${Math.round(value)}%`;

function CpuCard({ history, cores }) {
  const latest = history.at(-1);
  return (
    <SystemCard
      title="CPU"
      reading={latest ? `${latest.load.toFixed(1)}%` : '—'}
      note={
        <>
          <span>{pluralize(cores.length, 'core')}</span>
          <div className="cores" role="img" aria-label="Current load per core">
            {cores.map((core, index) => {
              const load = core.at(-1)?.load ?? 0;
              return (
                <span key={index} title={`Core ${index + 1}: ${load.toFixed(1)}%`}>
                  <i style={{ height: `${load}%` }} />
                </span>
              );
            })}
          </div>
        </>
      }
    >
      <Chart
        type="line"
        title="CPU load over time"
        labels={sampleLabels(history)}
        series={[
          { label: 'user', data: history.map(({ loadUser }) => loadUser) },
          { label: 'system', data: history.map(({ loadSystem }) => loadSystem) }
        ]}
        format={formatPercent}
      />
      <Legend labels={['User', 'System']} />
    </SystemCard>
  );
}

function MemoryCard({ history, mem }) {
  return (
    <SystemCard
      title="Memory"
      reading={mem ? formatPercent((mem.used / mem.total) * 100) : '—'}
      note={
        <>
          <span>{mem ? `${formatBytes(mem.used)} of ${formatBytes(mem.total)}` : 'Waiting for data'}</span>
          {mem?.swaptotal > 0 && (
            <span className={mem.swapused / mem.swaptotal > 0.95 ? 'error-text' : undefined}>
              Swap {formatBytes(mem.swapused)} of {formatBytes(mem.swaptotal)}
            </span>
          )}
        </>
      }
    >
      <Chart
        type="line"
        title="Used memory over time"
        labels={sampleLabels(history)}
        series={[{ label: 'used', data: history.map(({ used, total }) => (used / total) * 100) }]}
        format={formatPercent}
        max={100}
      />
      <Legend labels={['Used']} />
    </SystemCard>
  );
}

function NetworkCard({ history, networkStats }) {
  const [selected, setSelected] = useState('');
  const interfaces = (networkStats ?? []).map(({ iface }) => iface).filter(Boolean).sort();
  const rates = history.map((entry) => (selected ? entry.interfaces[selected] : entry) ?? { rxSec: 0, txSec: 0 });
  const latest = rates.at(-1);
  const formatRate = (value) => `${formatBytes(value)}/s`;

  return (
    <SystemCard
      title="Network"
      toolbar={
        <select
          className="select select--inline"
          aria-label="Network interface"
          value={selected}
          onChange={(event) => setSelected(event.target.value)}
        >
          <option value="">All interfaces</option>
          {interfaces.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      }
      note={
        <span className="num">
          {latest ? `${formatRate(latest.rxSec)} received, ${formatRate(latest.txSec)} sent` : 'Waiting for data'}
        </span>
      }
    >
      <Chart
        type="line"
        title="Network traffic over time"
        labels={sampleLabels(history)}
        series={[
          { label: 'received', data: rates.map(({ rxSec }) => rxSec) },
          { label: 'sent', data: rates.map(({ txSec }) => txSec) }
        ]}
        format={formatRate}
        suggestedMax={1024}
      />
      <Legend labels={['Received', 'Sent']} />
    </SystemCard>
  );
}

function useAutoRefresh() {
  const { revalidate } = useRevalidator();

  useEffect(() => {
    const interval = setInterval(() => {
      if (!document.hidden) {
        revalidate();
      }
    }, REFRESH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [revalidate]);
}

export default function Dashboard() {
  const { storageDirectory, streamNames, eventsCount, consumersCount, consumersBehind, recentEvents, activity, activityStream } =
    useLoaderData();
  const storeLink = useStoreLink();
  const sysinfo = useSysinfo();
  useAutoRefresh();

  const disk = findStorageMount(sysinfo.fsSize, storageDirectory);
  const node = sysinfo.processLoad?.[0];

  return (
    <>
      <PageHeader title="Dashboard">
        <span className="mono">{storageDirectory}</span>
      </PageHeader>

      <dl className="stats">
        <div className="stat">
          <dt>Events</dt>
          <dd className="num">{formatNumber(eventsCount)}</dd>
          <dd className="stat__note">
            {recentEvents.length > 0 && (
              <>
                last commit <TimeAgo value={recentEvents[0].committedAt} />
              </>
            )}
          </dd>
        </div>
        <div className="stat">
          <dt>Streams</dt>
          <dd className="num">{formatNumber(streamNames.length)}</dd>
          <dd className="stat__note">
            <Link to={storeLink('/streams')}>Browse streams</Link>
          </dd>
        </div>
        <div className="stat">
          <dt>Consumers</dt>
          <dd className="num">{formatNumber(consumersCount)}</dd>
          <dd className="stat__note">
            <Link to={storeLink('/consumers')}>{consumersBehind > 0 ? `${consumersBehind} behind` : consumersCount > 0 ? 'All up to date' : 'Browse consumers'}</Link>
          </dd>
        </div>
        <div className="stat">
          <dt>Disk</dt>
          <dd className="num">{disk ? formatPercent(disk.use) : '—'}</dd>
          <dd className="stat__note">
            {disk && <Meter value={disk.use} label="Used disk space" dangerAt={90} />}
            {disk ? `${formatBytes(disk.available)} free of ${formatBytes(disk.size)}` : 'Waiting for data'}
          </dd>
        </div>
        <div className="stat">
          <dt>Node.js processes</dt>
          <dd className="num">{node ? `${node.cpu.toFixed(1)}%` : '—'}</dd>
          <dd className="stat__note">{node ? `CPU, using ${node.mem.toFixed(1)}% of memory` : 'Waiting for data'}</dd>
        </div>
      </dl>

      <div className="grid-main">
        <ActivityCard activity={activity} activityStream={activityStream} streamNames={streamNames} />
        <RecentEventsCard events={recentEvents} />
      </div>

      <div className="grid-3">
        <CpuCard history={sysinfo.history.cpu} cores={sysinfo.history.cpus} />
        <MemoryCard history={sysinfo.history.mem} mem={sysinfo.mem} />
        <NetworkCard history={sysinfo.history.network} networkStats={sysinfo.networkStats} />
      </div>
    </>
  );
}
