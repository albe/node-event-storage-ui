import { useState } from 'react';
import { Link, useLoaderData, useNavigate, useRouteLoaderData } from 'react-router';
import { Info, Inbox, Search, SquarePen } from 'lucide-react';
import EventTable from './event-table';
import PageHeader from './page-header';
import Pager from './pager';
import StreamInfoPanel from './stream-info-panel';
import useStoreLink from '../hooks/store';
import { formatNumber, pluralize } from '../../helpers/format';

const PAGE_SIZES = [10, 25, 50, 100];

/** The page of a single stream, shared by the route for the newest events and the one for a specific position. */
export default function EventStream() {
  const { streamName, events, total, from, direction, amount, streamInfo } = useLoaderData();
  const { storeLocked } = useRouteLoaderData('root');
  const storeLink = useStoreLink();
  const navigate = useNavigate();
  const [showInfo, setShowInfo] = useState(false);
  const isBackwards = direction === 'backwards';
  const step = isBackwards ? -amount : amount;
  const firstPosition = isBackwards ? total : 1;

  function pageLink(position, { order = direction, size = amount } = {}) {
    return storeLink(`/streams/${encodeURIComponent(streamName)}/${position}/${order}/${size}`);
  }

  const next = from + step >= 1 && from + step <= total ? pageLink(from + step) : null;
  const clampedPrev = isBackwards ? Math.min(from - step, total) : Math.max(from - step, 1);
  const prev = from !== firstPosition ? pageLink(clampedPrev) : null;
  const lastShown = from + (isBackwards ? 1 - events.length : events.length - 1);
  const pageSizes = [...new Set([...PAGE_SIZES, amount])].sort((a, b) => a - b);

  return (
    <>
      <PageHeader
        title={streamName}
        parent={{ to: storeLink('/streams'), label: 'Streams' }}
        actions={
          <>
            <button
              type="button"
              className="btn"
              aria-expanded={showInfo}
              aria-controls="stream-info"
              onClick={() => setShowInfo((open) => !open)}
            >
              <Info size={16} aria-hidden="true" /> {showInfo ? 'Hide' : 'Show'} stream info
            </button>
            {streamName !== '_all' && (
              <Link className="btn" to={storeLink('/query', { types: streamName })}>
                <Search size={16} aria-hidden="true" /> Query
              </Link>
            )}
            {!storeLocked && streamInfo.isWriteStream && (
              <Link className="btn" to={storeLink('/commit-events', { stream: streamName })}>
                <SquarePen size={16} aria-hidden="true" /> Commit events
              </Link>
            )}
          </>
        }
      >
        {pluralize(total, 'event')}
      </PageHeader>

      <div id="stream-info" hidden={!showInfo}>
        <StreamInfoPanel streamInfo={streamInfo} />
      </div>

      {total === 0 ? (
        <div className="card empty">
          <Inbox size={24} aria-hidden="true" />
          <strong>No events in this stream</strong>
          <span>The stream is empty or does not exist. A stream that was just created can take a moment to show up.</span>
          <Link to={storeLink('/streams')} className="btn">
            All streams
          </Link>
        </div>
      ) : (
        <EventTable
          events={events}
          title="Events"
          showStream={events.some((event) => event.stream !== streamName)}
          toolbar={
            <>
              <label>
                <span className="sr-only">Events per page</span>
                <select
                  className="select select--inline"
                  value={amount}
                  onChange={(event) => navigate(pageLink(from, { size: event.target.value }), { preventScrollReset: true })}
                >
                  {pageSizes.map((size) => (
                    <option key={size} value={size}>
                      {size} per page
                    </option>
                  ))}
                </select>
              </label>
              <div className="segmented" role="group" aria-label="Order">
                <Link to={pageLink(total, { order: 'backwards' })} aria-current={isBackwards || undefined}>
                  Newest first
                </Link>
                <Link to={pageLink(1, { order: 'forwards' })} aria-current={!isBackwards || undefined}>
                  Oldest first
                </Link>
              </div>
            </>
          }
        >
          <Pager prev={prev} next={next}>
            Events{' '}
            <strong className="num">
              {formatNumber(Math.min(from, lastShown))}–{formatNumber(Math.max(from, lastShown))}
            </strong>{' '}
            of {formatNumber(total)}
          </Pager>
        </EventTable>
      )}
    </>
  );
}
