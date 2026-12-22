import fs from 'node:fs';
import { useMemo, useState } from 'react';
import { Link, useLoaderData } from 'react-router';
import { ChevronRight, FileText, Folder, FolderOpen, Search } from 'lucide-react';
import getEventStore from '../../eventstore';
import DateFormat from '../components/date';
import PageHeader from '../components/page-header';
import Pager from '../components/pager';
import usePagination from '../hooks/paginate';
import useStoreLink from '../hooks/store';
import { formatNumber, pluralize } from '../../helpers/format';

export const meta = () => [{ title: 'Streams · event-storage' }];

export async function loader({ request }) {
  const url = new URL(request.url);
  const storeNameOverride = url.searchParams.get('store') || undefined;
  const { eventstore } = await getEventStore({ readOnly: true }, storeNameOverride);

  const streams = Object.keys(eventstore.streams).map((streamName) => {
    const stream = eventstore.streams[streamName].index;
    const crtime = stream.crtime || fs.statSync(stream.fileName).birthtimeMs;
    return {
      name: streamName,
      length: stream.length,
      crtime
    };
  });

  // Streams starting with '_' should always be shown first, then newest streams.
  streams.sort((a, b) => {
    const aIsSystem = a.name.startsWith('_');
    const bIsSystem = b.name.startsWith('_');
    if (aIsSystem !== bIsSystem) return aIsSystem ? -1 : 1;
    return b.crtime - a.crtime;
  });

  return { streams };
}

/** Separates flat streams (no '/') from hierarchical ones and builds a recursive tree for the latter. */
function buildStreamTree(streams) {
  const createNode = () => ({ children: {}, stream: null });
  const root = createNode();
  const topLevelEntries = [];

  for (const stream of streams) {
    if (!stream.name.includes('/')) {
      topLevelEntries.push({ type: 'flat', stream });
      continue;
    }
    const parts = stream.name.split('/');
    const topLevelSegment = parts[0];

    if (!root.children[topLevelSegment]) {
      root.children[topLevelSegment] = createNode();
      topLevelEntries.push({
        type: 'group',
        segment: topLevelSegment,
        path: topLevelSegment,
        node: root.children[topLevelSegment]
      });
    }

    let node = root.children[topLevelSegment];
    for (const part of parts.slice(1, -1)) {
      if (!node.children[part]) node.children[part] = createNode();
      node = node.children[part];
    }
    const last = parts.at(-1);
    if (!node.children[last]) node.children[last] = createNode();
    node.children[last].stream = stream;
  }

  return topLevelEntries;
}

function sumLeaves(node, valueOf) {
  let sum = node.stream ? valueOf(node.stream) : 0;
  for (const child of Object.values(node.children)) sum += sumLeaves(child, valueOf);
  return sum;
}

function buildVisibleRows(topLevelEntries, isExpanded) {
  const rows = [];

  const addGroupRow = (segment, node, depth, path) => {
    const isOpen = isExpanded(path);
    rows.push({
      kind: 'group',
      id: `group:${path}`,
      path,
      segment,
      depth,
      isOpen,
      streamCount: sumLeaves(node, () => 1),
      eventCount: sumLeaves(node, (stream) => stream.length),
      counted: !isOpen
    });

    if (!isOpen) return;

    // A stream can share its name with a group, e.g. `orders/eu` next to `orders/eu/2026`.
    if (node.stream) {
      rows.push({
        kind: 'leaf',
        id: `leaf:${node.stream.name}`,
        path: `${path}/${segment}`,
        segment,
        depth: depth + 1,
        stream: node.stream,
        counted: true
      });
    }

    for (const [childSegment, childNode] of Object.entries(node.children)) {
      const childPath = `${path}/${childSegment}`;
      const hasChildren = Object.keys(childNode.children).length > 0;
      if (hasChildren) {
        addGroupRow(childSegment, childNode, depth + 1, childPath);
      } else if (childNode.stream) {
        rows.push({
          kind: 'leaf',
          id: `leaf:${childNode.stream.name}`,
          path: childPath,
          segment: childSegment,
          depth: depth + 1,
          stream: childNode.stream,
          counted: true
        });
      }
    }
  };

  for (const entry of topLevelEntries) {
    if (entry.type === 'flat') {
      rows.push({
        kind: 'leaf',
        id: `leaf:${entry.stream.name}`,
        path: entry.stream.name,
        segment: entry.stream.name,
        depth: 0,
        stream: entry.stream,
        counted: true
      });
      continue;
    }

    addGroupRow(entry.segment, entry.node, 0, entry.path);
  }

  return rows;
}

function buildPagedRows(rows, start, end) {
  const selectedIds = new Set();
  const ancestorPaths = new Set();
  let countedIndex = 0;

  const collectAncestors = (path) => {
    if (!path.includes('/')) return;
    const parts = path.split('/');
    for (let i = 1; i < parts.length; i++) {
      ancestorPaths.add(parts.slice(0, i).join('/'));
    }
  };

  for (const row of rows) {
    if (!row.counted) continue;
    if (countedIndex >= start && countedIndex < end) {
      selectedIds.add(row.id);
      collectAncestors(row.path);
    }
    countedIndex += 1;
  }

  return rows.filter((row) => selectedIds.has(row.id) || (row.kind === 'group' && ancestorPaths.has(row.path)));
}

function GroupRow({ row, onToggle }) {
  const FolderIcon = row.isOpen ? FolderOpen : Folder;
  return (
    <tr className="is-clickable" onClick={() => onToggle(row.path)}>
      <td style={{ paddingLeft: 16 + row.depth * 24 }}>
        <button
          type="button"
          className="tree-toggle"
          aria-expanded={row.isOpen}
          onClick={(event) => {
            event.stopPropagation();
            onToggle(row.path);
          }}
        >
          <ChevronRight size={16} className={`chevron muted${row.isOpen ? ' chevron--open' : ''}`} aria-hidden="true" />
          <FolderIcon size={16} className="muted" aria-hidden="true" />
          {row.segment}
          <span className="badge">{pluralize(row.streamCount, 'stream')}</span>
        </button>
      </td>
      <td className="right num muted">{formatNumber(row.eventCount)}</td>
      <td />
      <td />
    </tr>
  );
}

function StreamRow({ row, storeLink }) {
  const { name, length, crtime } = row.stream;
  return (
    <tr>
      <td style={{ paddingLeft: 40 + row.depth * 24 }}>
        <span className="tree-name">
          <FileText size={16} aria-hidden="true" />
          <Link to={storeLink(`/streams/${encodeURIComponent(name)}`)} title={name}>
            {row.segment}
          </Link>
        </span>
      </td>
      <td className="right num">{formatNumber(length)}</td>
      <td className="num muted nowrap">
        <DateFormat value={crtime} />
      </td>
      <td className="right">
        {name !== '_all' && (
          <Link to={storeLink('/query', { types: name })} aria-label={`Query ${name}`}>
            Query
          </Link>
        )}
      </td>
    </tr>
  );
}

export default function StreamsIndex() {
  const { streams } = useLoaderData();
  const storeLink = useStoreLink();
  const [filter, setFilter] = useState('');
  const [expandedPaths, setExpandedPaths] = useState(() => new Set());
  const needle = filter.trim().toLowerCase();

  const rows = useMemo(() => {
    const matching = needle ? streams.filter(({ name }) => name.toLowerCase().includes(needle)) : streams;
    // Matches inside of a group must be visible, so filtering opens all groups.
    return buildVisibleRows(buildStreamTree(matching), (path) => needle !== '' || expandedPaths.has(path));
  }, [streams, needle, expandedPaths]);

  const entryCount = rows.filter((row) => row.counted).length;
  const { start, end, prevPage, nextPage } = usePagination(entryCount);

  function togglePath(path) {
    setExpandedPaths((current) => {
      const next = new Set(current);
      if (!next.delete(path)) {
        next.add(path);
      }
      return next;
    });
  }

  return (
    <>
      <PageHeader title="Streams">{pluralize(streams.length, 'stream')} in this store</PageHeader>

      <section className="card">
        <div className="card__head">
          <div className="input-icon" style={{ flex: '0 1 360px' }}>
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              className="input"
              placeholder="Filter by name"
              aria-label="Filter streams by name"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            />
          </div>
        </div>
        {entryCount === 0 ? (
          <div className="empty">
            <strong>No matching streams</strong>
            <span>No stream name contains “{filter.trim()}”.</span>
            <button type="button" className="btn" onClick={() => setFilter('')}>
              Clear filter
            </button>
          </div>
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th style={{ width: '50%' }}>Name</th>
                    <th className="right">Events</th>
                    <th>Created</th>
                    <th>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {buildPagedRows(rows, start, end).map((row) =>
                    row.kind === 'group' ? (
                      <GroupRow key={row.id} row={row} onToggle={togglePath} />
                    ) : (
                      <StreamRow key={row.id} row={row} storeLink={storeLink} />
                    )
                  )}
                </tbody>
              </table>
            </div>
            {(prevPage || nextPage) && (
              <Pager prev={prevPage} next={nextPage}>
                Entries <strong className="num">{start + 1}–{end}</strong> of {formatNumber(entryCount)}
              </Pager>
            )}
          </>
        )}
      </section>
    </>
  );
}
