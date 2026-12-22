import { Link, data, useLoaderData } from 'react-router';
import { getConsumerDetails } from '../consumers.server';
import Json from '../components/json';
import Meter from '../components/meter';
import PageHeader from '../components/page-header';
import useStoreLink from '../hooks/store';
import { formatNumber } from '../../helpers/format';

export const meta = ({ loaderData }) => [{ title: `${loaderData?.consumerName ?? 'Consumer'} · event-storage` }];

export async function loader({ params, request }) {
  const storeName = new URL(request.url).searchParams.get('store') || undefined;
  const consumer = await getConsumerDetails(params.consumerIdentifier, storeName);
  if (!consumer) {
    throw data(null, { status: 404 });
  }
  return consumer;
}

export default function Consumer() {
  const { consumerName, streamName, streamLength, position, state } = useLoaderData();
  const storeLink = useStoreLink();
  const progress = streamLength > 0 ? Math.min(100, (position / streamLength) * 100) : 100;

  return (
    <>
      <PageHeader title={consumerName} parent={{ to: storeLink('/consumers'), label: 'Consumers' }}>
        Follows <Link to={storeLink(`/streams/${encodeURIComponent(streamName)}`)}>{streamName}</Link>
      </PageHeader>

      <dl className="stats">
        <div className="stat">
          <dt>Position</dt>
          <dd className="num">{formatNumber(position)}</dd>
          <dd className="stat__note">of {formatNumber(streamLength)} events</dd>
        </div>
        <div className="stat">
          <dt>Behind</dt>
          <dd className="num">{formatNumber(Math.max(0, streamLength - position))}</dd>
          <dd className="stat__note">events not yet consumed</dd>
        </div>
        <div className="stat">
          <dt>Progress</dt>
          <dd className="num">{progress.toFixed(progress === 100 ? 0 : 1)}%</dd>
          <dd className="stat__note">
            <Meter value={progress} label="Progress" />
          </dd>
        </div>
      </dl>

      <section className="card">
        <div className="card__head">
          <h2>State</h2>
        </div>
        <div className="card__body">
          <Json data={state} collapsed={3} />
        </div>
      </section>
    </>
  );
}
