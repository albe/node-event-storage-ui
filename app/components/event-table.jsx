import { Fragment, useState } from 'react';
import { Link } from 'react-router';
import { ChevronRight } from 'lucide-react';
import DateFormat from './date';
import Json from './json';
import useStoreLink from '../hooks/store';

const PREVIEW_LENGTH = 240;

function eventKey({ stream, metadata }) {
  return `${stream}@${metadata.commitId}@${metadata.commitVersion}@${metadata.streamVersion}`;
}

function previewOf(payload) {
  let text;
  if (typeof payload?.type === 'string') {
    const { type, ...rest } = payload;
    text = Object.keys(rest).length > 0 ? JSON.stringify(rest) : '';
  } else {
    text = JSON.stringify(payload) ?? '';
  }
  return text.slice(0, PREVIEW_LENGTH);
}

/**
 * Lists events as single lines, that expand to the full payload and metadata.
 *
 * @param {{payload: *, metadata: object, stream: string}[]} events
 * @param {string} title The heading of the list.
 * @param {boolean} [showStream] Whether to show the stream each event was written to.
 * @param {React.ReactNode} [toolbar] Additional controls next to the heading.
 * @param {React.ReactNode} [children] The content below the list.
 */
export default function EventTable({ events, title, showStream = false, toolbar, children }) {
  const [openKeys, setOpenKeys] = useState(() => new Set());
  const storeLink = useStoreLink();
  const allOpen = events.every((event) => openKeys.has(eventKey(event)));
  const columnCount = showStream ? 6 : 5;

  function toggle(key) {
    setOpenKeys((current) => {
      const next = new Set(current);
      if (!next.delete(key)) {
        next.add(key);
      }
      return next;
    });
  }

  function handleRowClick(key, event) {
    // Selecting text or following a link inside of the row must not toggle it.
    if (event.target.closest('a, button') || window.getSelection()?.toString()) {
      return;
    }
    toggle(key);
  }

  return (
    <section className="card">
      <div className="card__head">
        <h2>{title}</h2>
        <div className="row">
          {toolbar}
          <button
            type="button"
            className="btn btn--sm"
            onClick={() => setOpenKeys(new Set(allOpen ? [] : events.map(eventKey)))}
          >
            {allOpen ? 'Collapse all' : 'Expand all'}
          </button>
        </div>
      </div>
      <div className="table-wrap">
        <table className="table events">
          <thead>
            <tr>
              <th className="col-toggle">
                <span className="sr-only">Details</span>
              </th>
              <th className="col-version right">Version</th>
              {showStream && <th className="col-stream">Stream</th>}
              <th className="col-type">Type</th>
              <th>Payload</th>
              <th className="col-time">Committed</th>
            </tr>
          </thead>
          <tbody>
            {events.map((event) => {
              const key = eventKey(event);
              const { payload, metadata, stream } = event;
              const isOpen = openKeys.has(key);
              return (
                <Fragment key={key}>
                  <tr className={`is-clickable${isOpen ? ' is-open' : ''}`} onClick={(clickEvent) => handleRowClick(key, clickEvent)}>
                    <td>
                      <button
                        type="button"
                        className="toggle-btn"
                        aria-expanded={isOpen}
                        aria-label={`Details of event ${metadata.streamVersion} in ${stream}`}
                        onClick={() => toggle(key)}
                      >
                        <ChevronRight size={16} className={`chevron${isOpen ? ' chevron--open' : ''}`} aria-hidden="true" />
                      </button>
                    </td>
                    <td className="right num">{metadata.streamVersion}</td>
                    {showStream && (
                      <td title={stream}>
                        <Link to={storeLink(`/streams/${encodeURIComponent(stream)}`)}>{stream}</Link>
                      </td>
                    )}
                    <td className="event-type" title={payload?.type}>
                      {typeof payload?.type === 'string' ? payload.type : <span className="muted">—</span>}
                    </td>
                    <td className="preview">{previewOf(payload)}</td>
                    <td className="num muted">
                      <DateFormat value={metadata.committedAt} />
                    </td>
                  </tr>
                  {isOpen && (
                    <tr className="event-detail">
                      <td colSpan={columnCount}>
                        <div className="event-detail__grid">
                          <div>
                            <h3>Payload</h3>
                            <div className="json-box">
                              <Json data={payload} />
                            </div>
                          </div>
                          <div>
                            <h3>
                              Metadata · commit {metadata.commitId}, event {metadata.commitVersion + 1} of {metadata.commitSize}
                            </h3>
                            <div className="json-box">
                              <Json data={metadata} />
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {children}
    </section>
  );
}
