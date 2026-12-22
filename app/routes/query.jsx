import { useEffect, useMemo, useRef, useState } from 'react';
import Select from 'react-select';
import { Form, useFetcher, useLoaderData, useSearchParams } from 'react-router';
import { Plus, Search, X } from 'lucide-react';
import getEventStore from '../../eventstore';
import Alert from '../components/alert';
import EventTable from '../components/event-table';
import PageHeader from '../components/page-header';
import Pager from '../components/pager';
import {
  MATCHER_OPERATORS,
  addCondition,
  isObjectRecord,
  listConditions,
  parseMatcher,
  parseMatcherValue,
  parseMatcherValues,
  removeCondition
} from '../../helpers/matcher';
import { formatNumber, pluralize } from '../../helpers/format';

export const meta = () => [{ title: 'Query · event-storage' }];
const MATCHER_HINT_SAMPLE_SIZE = 120;
const MATCHER_HINT_EXAMPLE_LIMIT = 4;
const OPERATOR_LABELS = Object.fromEntries(MATCHER_OPERATORS.map(({ value, label }) => [value, label]));

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function normalizeSelectedTypes(types, availableTypes) {
  const available = new Set(availableTypes);
  return types.filter((type) => type && available.has(type));
}

function buildMatcher(matcherText) {
  if (!matcherText || matcherText.trim() === '') {
    return { matcher: null, error: null };
  }
  try {
    return { matcher: JSON.parse(matcherText), error: null };
  } catch (error) {
    return {
      matcher: null,
      error: `Matcher JSON is invalid: ${error.message}`
    };
  }
}

function registerMatcherHintValue(hintMap, path, value) {
  if (!path) {
    return;
  }
  if (!hintMap.has(path)) {
    hintMap.set(path, new Set());
  }
  const examples = hintMap.get(path);
  if (examples.size >= MATCHER_HINT_EXAMPLE_LIMIT) {
    return;
  }
  examples.add(JSON.stringify(value));
}

function collectMatcherHints(hintMap, basePath, value, depth = 0) {
  if (depth > 4 || value === undefined) {
    return;
  }

  if (!isObjectRecord(value)) {
    registerMatcherHintValue(hintMap, basePath, value);
    return;
  }

  for (const [key, nestedValue] of Object.entries(value)) {
    const nextPath = basePath ? `${basePath}.${key}` : key;
    if (isObjectRecord(nestedValue)) {
      collectMatcherHints(hintMap, nextPath, nestedValue, depth + 1);
      continue;
    }
    if (Array.isArray(nestedValue)) {
      registerMatcherHintValue(hintMap, nextPath, nestedValue);
      continue;
    }
    registerMatcherHintValue(hintMap, nextPath, nestedValue);
  }
}

function createMatcherHints(eventstore, selectedTypes) {
  if (!(selectedTypes instanceof Array) || selectedTypes.length === 0) {
    return [];
  }

  const hintMap = new Map();
  const samplePerType = Math.max(1, Math.floor(MATCHER_HINT_SAMPLE_SIZE / selectedTypes.length));

  for (const streamName of selectedTypes) {
    const stream = eventstore.getEventStream(streamName);
    if (stream === false) {
      continue;
    }

    stream
      .from(1)
      .forwards(samplePerType)
      .forEach((payload, metadata) => {
        collectMatcherHints(hintMap, 'payload', payload);
        collectMatcherHints(hintMap, 'metadata', metadata);
      });
  }

  return [...hintMap.entries()]
    .map(([path, examples]) => ({ path, examples: [...examples] }))
    .sort((left, right) => left.path.localeCompare(right.path));
}

export async function loader({ request }) {
  const url = new URL(request.url);
  const searchParams = url.searchParams;
  const storeNameOverride = searchParams.get('store') || undefined;
  const { eventstore } = await getEventStore({ readOnly: true }, storeNameOverride);

  const types = Object.keys(eventstore.streams)
    .filter((streamName) => streamName !== '_all')
    .sort((left, right) => left.localeCompare(right));

  const selectedTypes = normalizeSelectedTypes(searchParams.getAll('types'), types);
  const hintsOnly = searchParams.get('hintsOnly') === '1';
  const hintsKey = searchParams.get('hintsKey') || selectedTypes.join('\u0001');
  const matcherText = searchParams.get('matcher') || '';
  const minRevisionInput = searchParams.get('minRevision') || '';

  const from = parsePositiveInt(searchParams.get('from'), 1);
  const amount = Math.min(parsePositiveInt(searchParams.get('amount'), 10), 200);
  const direction = searchParams.get('direction') === 'backwards' ? 'backwards' : 'forwards';
  const minRevision = parsePositiveInt(minRevisionInput, 1);

  const matcherResult = buildMatcher(matcherText);
  const matcherHints = createMatcherHints(eventstore, selectedTypes);
  if (hintsOnly) {
    return { matcherHints, hintsKey };
  }
  const result = {
    types,
    selectedTypes,
    matcherText,
    minRevisionInput,
    minRevision,
    direction,
    amount,
    from,
    next: 0,
    prev: 0,
    total: 0,
    stream: [],
    matcherHints,
    condition: null,
    error: matcherResult.error
  };

  if (selectedTypes.length === 0 || matcherResult.error) {
    return result;
  }

  try {
    const { stream: queryStream, condition } = eventstore.query(
      selectedTypes,
      matcherResult.matcher,
      minRevision,
      false
    );
    // `from` is a 1-based position within the query result. The revisions of the query stream are global
    // store revisions, so the page is taken from the matching events while counting the total.
    let total = 0;
    const events = [];
    queryStream.forEach((payload, metadata, streamName) => {
      total++;
      const onPage = direction === 'backwards'
        ? total <= from && total > from - amount
        : total >= from && total < from + amount;
      if (onPage) {
        events.push({ payload, metadata, stream: streamName });
      }
    });
    if (direction === 'backwards') {
      events.reverse();
    }

    const next = direction === 'backwards'
      ? Math.max(from - amount, 0)
      : (from + events.length - 1 < total ? from + amount : 0);

    return {
      ...result,
      stream: events,
      total,
      next,
      prev: direction === 'backwards' ? from + amount : from - amount,
      condition: {
        noneMatchAfter: condition.noneMatchAfter
      },
      error: null
    };
  } catch (error) {
    return {
      ...result,
      error: error?.message || 'Query could not be executed.'
    };
  }
}

function tryParseMatcher(text) {
  try {
    return { matcher: parseMatcher(text), error: null };
  } catch (error) {
    return { matcher: null, error: error.message };
  }
}

/** Suggests the fields and values that occur in the selected types. */
function useMatcherHints(initialHints, selectedTypes, store) {
  const fetcher = useFetcher();
  const typesKey = selectedTypes.join('\u0001');
  const requestedKey = useRef(typesKey);
  const [hints, setHints] = useState(initialHints);

  useEffect(() => setHints(initialHints), [initialHints]);

  useEffect(() => {
    if (typesKey === requestedKey.current) {
      return;
    }
    requestedKey.current = typesKey;
    const params = new URLSearchParams([
      ...(store ? [['store', store]] : []),
      ...selectedTypes.map((type) => ['types', type]),
      ['hintsOnly', '1'],
      ['hintsKey', typesKey]
    ]);
    const timeout = setTimeout(() => fetcher.load(`/query?${params}`), 300);
    return () => clearTimeout(timeout);
  }, [typesKey, store]);

  useEffect(() => {
    if (fetcher.data?.hintsKey === requestedKey.current) {
      setHints(fetcher.data.matcherHints);
    }
  }, [fetcher.data]);

  return hints;
}

function ConditionBuilder({ hints, matcher, onAdd }) {
  const [path, setPath] = useState('');
  const [operator, setOperator] = useState('$eq');
  const [value, setValue] = useState('');
  const examples = hints.find((hint) => hint.path === path)?.examples ?? [];

  function add() {
    const operand = operator === '$in' ? parseMatcherValues(value) : parseMatcherValue(value);
    onAdd(addCondition(matcher, path.split('.'), operator, operand));
    setValue('');
  }

  const canAdd = matcher !== null && path.split('.').every(Boolean) && value.trim() !== '';

  return (
    <div className="field">
      <span className="label">Add a condition</span>
      <div className="rule-builder">
        <input
          type="text"
          data-testid="matcher-path"
          className="input"
          list="matcher-paths"
          aria-label="Field"
          placeholder="Field, e.g. payload.userId"
          value={path}
          onChange={(event) => setPath(event.target.value.trim())}
        />
        <select
          data-testid="matcher-operator"
          className="select"
          aria-label="Comparison"
          value={operator}
          onChange={(event) => setOperator(event.target.value)}
        >
          {MATCHER_OPERATORS.map(({ value: name, label }) => (
            <option key={name} value={name}>
              {label}
            </option>
          ))}
        </select>
        <input
          type="text"
          data-testid="matcher-value"
          className="input"
          list="matcher-values"
          aria-label="Value"
          placeholder={operator === '$in' ? 'Value, value, …' : 'Value'}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            // Enter adds the condition instead of submitting the form.
            if (event.key === 'Enter') {
              event.preventDefault();
              if (canAdd) {
                add();
              }
            }
          }}
        />
        <button type="button" data-testid="matcher-add-rule" className="btn" disabled={!canAdd} onClick={add}>
          <Plus size={15} aria-hidden="true" /> Add
        </button>
      </div>
      <datalist id="matcher-paths">
        {hints.map((hint) => (
          <option key={hint.path} value={hint.path} />
        ))}
      </datalist>
      <datalist id="matcher-values">
        {examples.map((example) => (
          <option key={example} value={example} />
        ))}
      </datalist>
      <span className="hint">
        {examples.length > 0
          ? `Values in this field: ${examples.join(', ')}`
          : 'Fields are suggested from the events of the selected types.'}
      </span>
    </div>
  );
}

export default function QueryPage() {
  const loaderData = useLoaderData();
  const { types, selectedTypes, matcherText, minRevisionInput, stream, total, from, prev, next, amount, direction, condition, error } =
    loaderData;
  const [searchParams] = useSearchParams();
  const store = searchParams.get('store');
  const [selectedValues, setSelectedValues] = useState(selectedTypes);
  const [matcherInput, setMatcherInput] = useState(matcherText);
  const [showJson, setShowJson] = useState(false);
  const hints = useMatcherHints(loaderData.matcherHints, selectedValues, store);
  const { matcher, error: matcherError } = useMemo(() => tryParseMatcher(matcherInput), [matcherInput]);
  const conditions = matcher ? listConditions(matcher) : [];

  // Follow the URL when a query is opened by a link or the browser history.
  useEffect(() => setSelectedValues(selectedTypes), [selectedTypes.join('\u0001')]);
  useEffect(() => setMatcherInput(matcherText), [matcherText]);

  function updateMatcher(updated) {
    setMatcherInput(Object.keys(updated).length > 0 ? JSON.stringify(updated, null, 2) : '');
  }

  function pageLink(position) {
    const params = new URLSearchParams(searchParams);
    params.set('from', String(position));
    params.set('amount', String(amount));
    params.set('direction', direction);
    return `/query?${params}`;
  }

  const hasRun = selectedTypes.length > 0 && !error;
  const lastShown = from + (direction === 'backwards' ? 1 - stream.length : stream.length - 1);

  return (
    <>
      <PageHeader title="Query">Finds events by type and by the values in their payload and metadata.</PageHeader>

      <Form method="get" className="card">
        {store && <input type="hidden" name="store" value={store} />}
        <div className="card__body stack">
          <div className="query-types">
            <div className="field">
              <label htmlFor="types">Event types</label>
              <Select
                unstyled
                inputId="types"
                instanceId="types"
                classNamePrefix="react-select"
                isMulti
                options={types.map((type) => ({ value: type, label: type }))}
                value={selectedValues.map((type) => ({ value: type, label: type }))}
                onChange={(options) => setSelectedValues(options.map(({ value }) => value))}
                placeholder="Select one or more types"
                noOptionsMessage={() => 'No matching event types'}
              />
              {selectedValues.map((type) => (
                <input key={type} type="hidden" name="types" value={type} />
              ))}
            </div>
            <div className="field">
              <label htmlFor="minRevision">From revision</label>
              <input
                key={minRevisionInput}
                id="minRevision"
                name="minRevision"
                type="number"
                min="1"
                className="input"
                placeholder="1"
                defaultValue={minRevisionInput}
              />
            </div>
          </div>

          <ConditionBuilder hints={hints} matcher={matcher} onAdd={updateMatcher} />

          {conditions.length > 0 && (
            <div className="row" aria-label="Conditions" role="list">
              {conditions.map((rule) => {
                const path = rule.path.join('.');
                return (
                  <span key={`${path} ${rule.operator}`} className="rule" role="listitem">
                    <span>
                      <b>{path}</b> {OPERATOR_LABELS[rule.operator]} {JSON.stringify(rule.value)}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove condition on ${path}`}
                      onClick={() => updateMatcher(removeCondition(matcher, rule))}
                    >
                      <X size={14} aria-hidden="true" />
                    </button>
                  </span>
                );
              })}
            </div>
          )}

          <div className="field" hidden={!showJson && !matcherError}>
            <label htmlFor="matcher">Matcher (JSON)</label>
            <textarea
              id="matcher"
              name="matcher"
              className="textarea"
              rows={8}
              spellCheck={false}
              placeholder={'{\n  "payload": { "amount": { "$gte": 100 } }\n}'}
              value={matcherInput}
              onChange={(event) => setMatcherInput(event.target.value)}
              aria-invalid={matcherError !== null}
              aria-describedby="matcher-error"
            />
            <span id="matcher-error" className="error-text">
              {matcherError}
            </span>
          </div>
        </div>
        <div className="card__foot">
          <button type="button" className="btn btn--quiet" aria-expanded={showJson} onClick={() => setShowJson((show) => !show)}>
            {showJson ? 'Hide JSON matcher' : 'Edit as JSON'}
          </button>
          <button type="submit" className="btn btn--primary" disabled={selectedValues.length === 0 || matcherError !== null}>
            <Search size={15} aria-hidden="true" /> Run query
          </button>
        </div>
      </Form>

      {error && <Alert kind="danger">{error}</Alert>}

      {!hasRun && !error && (
        <div className="card empty">
          <Search size={24} aria-hidden="true" />
          <strong>No query yet</strong>
          <span>Select at least one event type and run the query.</span>
        </div>
      )}

      {hasRun && total === 0 && (
        <div className="card empty">
          <strong>No matching events</strong>
          <span>Remove a condition or add another event type.</span>
        </div>
      )}

      {hasRun && total > 0 && (
        <EventTable
          key={searchParams.toString()}
          events={stream}
          title={pluralize(total, 'matching event')}
          showStream
          toolbar={
            condition && (
              <span className="badge" title="Use this revision in a commit condition, to only commit if no newer event matches this query.">
                Condition revision {condition.noneMatchAfter}
              </span>
            )
          }
        >
          <Pager prev={prev > 0 ? pageLink(prev) : null} next={next > 0 ? pageLink(next) : null}>
            Showing {pluralize(stream.length, 'event')}
            {stream.length > 0 && stream.length < total && (
              <span className="num">
                {' '}
                ({formatNumber(Math.min(from, lastShown))}–{formatNumber(Math.max(from, lastShown))})
              </span>
            )}
          </Pager>
        </EventTable>
      )}
    </>
  );
}
