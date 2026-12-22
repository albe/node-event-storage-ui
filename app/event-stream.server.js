import getEventStore from '../eventstore';

const DEFAULT_AMOUNT = 25;
const MAX_AMOUNT = 200;

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(value ?? '', 10);
  return parsed > 0 ? parsed : fallback;
}

function readStreamInfo(eventstore, streamName) {
  const indexMetadata = eventstore.streams[streamName]?.index?.metadata || null;
  const partitionName = `${eventstore.storage.storageFile}.${streamName}`;
  const partition = Object.values(eventstore.storage.partitions).find(({ name }) => name === partitionName);
  if (partition) {
    partition.open();
  }

  return {
    matcher: indexMetadata?.matcher ?? null,
    indexMetadata,
    isWriteStream: Boolean(partition),
    partitionMetadata: partition?.metadata || null
  };
}

/**
 * Loads one page of a stream. Without a position the page starts at the newest event when reading backwards
 * and at the oldest event when reading forwards.
 */
export async function loadStreamPage({ params, request }) {
  const { streamName } = params;
  const storeName = new URL(request.url).searchParams.get('store') || undefined;
  const { eventstore } = await getEventStore({ readOnly: true }, storeName);

  const direction = params.direction === 'forwards' ? 'forwards' : 'backwards';
  const amount = Math.min(parsePositiveInt(params.amount, DEFAULT_AMOUNT), MAX_AMOUNT);
  const stream = eventstore.getEventStream(streamName);
  const total = stream === false ? 0 : Math.max(0, eventstore.getStreamVersion(streamName));
  const from = Math.min(parsePositiveInt(params.from, direction === 'backwards' ? total : 1), Math.max(total, 1));

  const events = [];
  if (total > 0) {
    stream
      .from(from)
      [direction](amount)
      .forEach((payload, metadata, stream) => events.push({ payload, metadata, stream }));
  }

  return {
    streamName,
    events,
    total,
    from,
    direction,
    amount,
    streamInfo: readStreamInfo(eventstore, streamName)
  };
}
