import { useEffect, useState } from 'react';
import { Form, Link, data, useActionData, useLoaderData, useNavigation, useSearchParams } from 'react-router';
import { ChevronRight } from 'lucide-react';
import getEventStore, { getStoreLockStatus, commitToEventStore } from '../../eventstore';
import Alert from '../components/alert';
import Json from '../components/json';
import PageHeader from '../components/page-header';
import useStoreLink from '../hooks/store';
import { pluralize } from '../../helpers/format';

export const meta = () => [{ title: 'Commit events · event-storage' }];

export async function loader({ request }) {
  const storeNameOverride = new URL(request.url).searchParams.get('store') || undefined;
  if (getStoreLockStatus(storeNameOverride)) {
    return { storeLocked: true, streamNames: [] };
  }
  const { eventstore } = await getEventStore({ readOnly: true }, storeNameOverride);
  return { storeLocked: false, streamNames: Object.keys(eventstore.streams).filter((name) => name !== '_all').sort() };
}

export async function action({ request }) {
  const url = new URL(request.url);
  const storeNameOverride = url.searchParams.get('store') || undefined;

  const formData = await request.formData();
  const streamName = formData.get('streamName')?.trim();
  const eventsJson = formData.get('events')?.trim();
  const metadataJson = formData.get('metadata')?.trim();

  if (!streamName) {
    return data({ error: 'Stream name is required.' }, { status: 400 });
  }

  let events;
  try {
    events = JSON.parse(eventsJson);
  } catch {
    return data({ error: 'Events field contains invalid JSON.' }, { status: 400 });
  }

  let metadata = undefined;
  if (metadataJson) {
    try {
      metadata = JSON.parse(metadataJson);
    } catch {
      return data({ error: 'Metadata field contains invalid JSON.' }, { status: 400 });
    }
  }

  try {
    await commitToEventStore(streamName, events, metadata, storeNameOverride);
    return { success: true, streamName };
  } catch (err) {
    return data(
      { error: err?.message || 'Failed to commit events. The store may be locked.' },
      { status: 500 }
    );
  }
}

function tryParseJson(text) {
  if (!text.trim()) {
    return { value: null, error: null, empty: true };
  }
  try {
    return { value: JSON.parse(text), error: null, empty: false };
  } catch (error) {
    return { value: null, error: error.message, empty: false };
  }
}

function JsonField({ id, label, hint, rows, placeholder, value, result, onChange }) {
  return (
    <div className="field">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <label htmlFor={id} className="label">
          {label} <span className="hint">{hint}</span>
        </label>
        <button
          type="button"
          className="btn btn--quiet btn--sm"
          disabled={result.empty || result.error !== null}
          onClick={() => onChange(JSON.stringify(result.value, null, 2))}
        >
          Format
        </button>
      </div>
      <textarea
        id={id}
        name={id}
        className="textarea"
        rows={rows}
        placeholder={placeholder}
        spellCheck={false}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={result.error !== null}
        aria-describedby={`${id}-error`}
      />
      <span id={`${id}-error`} className="error-text">
        {result.error && `Syntax error: ${result.error}`}
      </span>
    </div>
  );
}

export default function CommitEvents() {
  const { storeLocked, streamNames } = useLoaderData();
  const actionData = useActionData();
  const navigation = useNavigation();
  const [searchParams] = useSearchParams();
  const storeLink = useStoreLink();
  const isSubmitting = navigation.state === 'submitting';

  const [streamName, setStreamName] = useState(searchParams.get('stream') ?? '');
  const [eventsText, setEventsText] = useState('');
  const [metadataText, setMetadataText] = useState('');
  const [metadataExpanded, setMetadataExpanded] = useState(false);

  // Leaving committed events in the form invites to commit them twice.
  useEffect(() => {
    if (actionData?.success) {
      setEventsText('');
    }
  }, [actionData]);

  const eventsResult = tryParseJson(eventsText);
  const metadataResult = tryParseJson(metadataText);
  const isValid = streamName.trim() && !eventsResult.empty && !eventsResult.error && !metadataResult.error;
  const eventCount = Array.isArray(eventsResult.value) ? eventsResult.value.length : 1;

  if (storeLocked) {
    return (
      <>
        <PageHeader title="Commit events" />
        <Alert kind="warning">
          This store is locked by an external process. Events can be committed here once that process releases the lock.
        </Alert>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Commit events">Appends events to a stream. Committed events can not be changed.</PageHeader>

      {actionData?.success && (
        <Alert kind="success">
          Events committed successfully to stream &quot;{actionData.streamName}&quot;.{' '}
          <Link to={storeLink(`/streams/${encodeURIComponent(actionData.streamName)}`)}>View stream</Link>
        </Alert>
      )}
      {actionData?.error && <Alert kind="danger">{actionData.error}</Alert>}

      <Form method="post" className="grid-2">
        <section className="card">
          <div className="card__body stack">
            <div className="field">
              <label htmlFor="streamName">Stream</label>
              <input
                id="streamName"
                name="streamName"
                type="text"
                className="input"
                list="streamNames"
                placeholder="An existing or a new stream"
                autoComplete="off"
                value={streamName}
                onChange={(event) => setStreamName(event.target.value)}
                required
              />
              <datalist id="streamNames">
                {streamNames.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>
            <JsonField
              id="events"
              label="Events"
              hint="JSON object or array of objects"
              rows={12}
              placeholder={'[\n  { "type": "OrderPlaced", "orderId": "abc-123" }\n]'}
              value={eventsText}
              result={eventsResult}
              onChange={setEventsText}
            />
            <div className="stack" style={{ gap: 8 }}>
              <button
                type="button"
                className="tree-toggle"
                aria-expanded={metadataExpanded}
                aria-controls="metadata-section"
                onClick={() => setMetadataExpanded((expanded) => !expanded)}
              >
                <ChevronRight size={16} className={`chevron${metadataExpanded ? ' chevron--open' : ''}`} aria-hidden="true" />
                Metadata <span className="hint">optional, added to every event</span>
              </button>
              <div id="metadata-section" hidden={!metadataExpanded}>
                <JsonField
                  id="metadata"
                  label="Metadata"
                  hint="JSON object"
                  rows={5}
                  placeholder={'{\n  "correlationId": "abc123"\n}'}
                  value={metadataText}
                  result={metadataResult}
                  onChange={setMetadataText}
                />
              </div>
            </div>
          </div>
          <div className="card__foot">
            <span>{metadataResult.error && !metadataExpanded && <span className="error-text">The metadata is not valid JSON.</span>}</span>
            <button type="submit" className="btn btn--primary" disabled={isSubmitting || !isValid}>
              {isSubmitting ? 'Committing…' : isValid ? `Commit ${pluralize(eventCount, 'event')}` : 'Commit events'}
            </button>
          </div>
        </section>

        <section className="card sticky">
          <div className="card__head">
            <h2>Preview</h2>
          </div>
          <div className="card__body stack">
            {eventsResult.value === null ? (
              <div className="empty">
                <strong>{eventsResult.error ? 'Not valid JSON yet' : 'Nothing to preview'}</strong>
                <span>The events show up here as they will be stored.</span>
              </div>
            ) : (
              <Json data={eventsResult.value} />
            )}
            {metadataResult.value !== null && (
              <div>
                <h3>Metadata</h3>
                <Json data={metadataResult.value} />
              </div>
            )}
          </div>
        </section>
      </Form>
    </>
  );
}
