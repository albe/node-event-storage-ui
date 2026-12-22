import { loadStreamPage } from '../event-stream.server';

export const meta = ({ params }) => [{ title: `${params.streamName} · event-storage` }];

export const loader = loadStreamPage;

export { default } from '../components/event-stream';
