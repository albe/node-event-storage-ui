import { data } from 'react-router';
import { Form, Link, useActionData, useFetcher, useLoaderData, useNavigation } from 'react-router';
import { useEffect, useMemo, useState } from 'react';
import { Play } from 'lucide-react';
import getEventStore from '../../eventstore';
import { createConsumer, previewConsumerState } from '../consumers.server';
import Alert from '../components/alert';
import Json from '../components/json';
import PageHeader from '../components/page-header';
import useStoreLink from '../hooks/store';

const defaultConsumerLogic =
  '(event, state, setState) => {\n  setState({ ...state, count: (state.count || 0) + 1 });\n}';

export const meta = () => [{ title: 'Create consumer · event-storage' }];

export async function loader({ request }) {
  const url = new URL(request.url);
  const storeNameOverride = url.searchParams.get('store') || undefined;
  const { eventstore } = await getEventStore({ readOnly: true }, storeNameOverride);

  return { streamNames: Object.keys(eventstore.streams).sort() };
}

function tryParseInitialState(initialStateText) {
  if (!initialStateText || !initialStateText.trim()) {
    return {};
  }

  let initialState;
  try {
    initialState = JSON.parse(initialStateText);
  } catch {
    throw new Error('Initial state must be valid JSON.');
  }

  if (initialState === null || Array.isArray(initialState) || typeof initialState !== 'object') {
    throw new Error('Initial state must be a JSON object.');
  }

  return initialState;
}

export async function action({ request }) {
  const url = new URL(request.url);
  const storeNameOverride = url.searchParams.get('store') || undefined;
  const formData = await request.formData();
  const intent = formData.get('intent');
  const streamName = String(formData.get('streamName') || '').trim();
  const consumerName = String(formData.get('consumerName') || '').trim();
  const consumerLogic = String(formData.get('consumerLogic') || '').trim();
  const initialStateText = String(formData.get('initialState') || '').trim();

  try {
    const initialState = tryParseInitialState(initialStateText);

    if (intent === 'preview') {
      const result = await previewConsumerState(
        { streamNames: [streamName], consumerLogic, initialState },
        storeNameOverride
      );
      return { intent, previewState: result.state, streamNames: result.streamNames };
    }

    if (intent === 'create') {
      const result = await createConsumer(
        { streamName, consumerName, consumerLogic, initialState },
        storeNameOverride
      );
      return {
        intent,
        success: true,
        consumerIdentifier: result.consumerIdentifier
      };
    }

    return data({ error: 'Unknown action.' }, { status: 400 });
  } catch (err) {
    return data(
      {
        intent,
        error: err?.message || 'Consumer operation failed.'
      },
      { status: 400 }
    );
  }
}

export default function CreateConsumer() {
  const { streamNames } = useLoaderData();
  const storeLink = useStoreLink();
  const actionData = useActionData();
  const previewFetcher = useFetcher();
  const navigation = useNavigation();

  const [streamName, setStreamName] = useState(streamNames[0] || '');
  const [consumerName, setConsumerName] = useState('');
  const [consumerLogic, setConsumerLogic] = useState(defaultConsumerLogic);
  const [initialState, setInitialState] = useState('{}');

  useEffect(() => {
    if (streamName === '' && streamNames.length > 0) {
      setStreamName(streamNames[0]);
    }
  }, [streamName, streamNames]);

  const isCreating = navigation.state === 'submitting' && navigation.formData?.get('intent') === 'create';
  const isPreviewing = previewFetcher.state !== 'idle';
  const isCreateSuccess = actionData?.intent === 'create' && actionData?.success;
  const createError = actionData?.intent === 'create' ? actionData?.error : null;
  const previewResponse =
    previewFetcher.data?.intent === 'preview'
      ? previewFetcher.data
      : actionData?.intent === 'preview'
        ? actionData
        : null;
  const previewError = previewResponse?.error || null;
  const previewState = previewResponse?.previewState ?? null;

  const initialStateValidation = useMemo(() => {
    if (!initialState.trim()) {
      return { isValid: true, error: null };
    }
    try {
      const parsed = JSON.parse(initialState);
      if (parsed === null || Array.isArray(parsed) || typeof parsed !== 'object') {
        return { isValid: false, error: 'Initial state must be a JSON object.' };
      }
      return { isValid: true, error: null };
    } catch {
      return { isValid: false, error: 'Initial state must be valid JSON.' };
    }
  }, [initialState]);

  const canPreview = streamNames.includes(streamName) && !!consumerLogic.trim() && initialStateValidation.isValid;
  const canCreate = canPreview && !!consumerName.trim();

  return (
    <>
      <PageHeader title="Create consumer" parent={{ to: storeLink('/consumers'), label: 'Consumers' }}>
        A consumer follows a stream and derives a state from its events.
      </PageHeader>

      {isCreateSuccess && (
        <Alert kind="success">
          Consumer &quot;{actionData.consumerIdentifier}&quot; created.{' '}
          <Link to={storeLink(`/consumers/${encodeURIComponent(actionData.consumerIdentifier)}`)}>Open consumer</Link>
        </Alert>
      )}
      {createError && <Alert kind="danger">{createError}</Alert>}

      <div className="grid-2">
        <section className="card">
          <div className="card__body stack">
            <div className="field">
              <label htmlFor="streamName">Stream</label>
              <select
                id="streamName"
                name="streamName"
                className="select"
                value={streamName}
                onChange={(e) => setStreamName(e.target.value)}
              >
                {streamNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="consumerName">Name</label>
              <input
                id="consumerName"
                name="consumerName"
                type="text"
                className="input"
                value={consumerName}
                onChange={(e) => setConsumerName(e.target.value)}
                placeholder="e.g. active-users"
                autoComplete="off"
                aria-describedby="consumerName-hint"
              />
              <span id="consumerName-hint" className="hint">
                Only needed to create the consumer, not for the preview.
              </span>
            </div>
            <div className="field">
              <label htmlFor="consumerLogic">Event handler (JavaScript function)</label>
              <textarea
                id="consumerLogic"
                name="consumerLogic"
                className="textarea"
                rows={10}
                spellCheck={false}
                value={consumerLogic}
                placeholder={defaultConsumerLogic}
                onChange={(e) => setConsumerLogic(e.target.value)}
                aria-describedby="consumerLogic-hint"
              />
              <span id="consumerLogic-hint" className="hint">
                Runs once per event. The event has a <code>payload</code>, <code>metadata</code> and <code>stream</code>.
              </span>
            </div>
            <div className="field">
              <label htmlFor="initialState">Initial state (JSON object)</label>
              <textarea
                id="initialState"
                name="initialState"
                className="textarea"
                rows={3}
                spellCheck={false}
                value={initialState}
                placeholder="{}"
                onChange={(e) => setInitialState(e.target.value)}
                aria-invalid={!initialStateValidation.isValid}
                aria-describedby="initialState-error"
              />
              <span id="initialState-error" className="error-text">
                {initialStateValidation.error}
              </span>
            </div>
          </div>
          <div className="card__foot">
            <previewFetcher.Form method="post">
              <input type="hidden" name="intent" value="preview" />
              <input type="hidden" name="streamName" value={streamName} />
              <input type="hidden" name="consumerName" value={consumerName.trim() || 'preview-state'} />
              <input type="hidden" name="consumerLogic" value={consumerLogic} />
              <input type="hidden" name="initialState" value={initialState} />
              <button type="submit" className="btn" disabled={!canPreview || isPreviewing}>
                <Play size={15} aria-hidden="true" /> {isPreviewing ? 'Running…' : 'Preview'}
              </button>
            </previewFetcher.Form>
            <Form method="post">
              <input type="hidden" name="intent" value="create" />
              <input type="hidden" name="streamName" value={streamName} />
              <input type="hidden" name="consumerName" value={consumerName} />
              <input type="hidden" name="consumerLogic" value={consumerLogic} />
              <input type="hidden" name="initialState" value={initialState} />
              <button type="submit" className="btn btn--primary" disabled={!canCreate || isCreating}>
                {isCreating ? 'Creating…' : 'Create consumer'}
              </button>
            </Form>
          </div>
        </section>

        <section className="card sticky" aria-live="polite">
          <div className="card__head">
            <h2>Resulting state</h2>
          </div>
          <div className="card__body">
            {previewError && <Alert kind="danger">{previewError}</Alert>}
            {!previewError && previewState === null && (
              <div className="empty">
                <strong>No preview yet</strong>
                <span>The preview runs the handler over all events of the stream, without storing anything.</span>
              </div>
            )}
            {!previewError && previewState !== null && <Json data={previewState} />}
          </div>
        </section>
      </div>
    </>
  );
}
