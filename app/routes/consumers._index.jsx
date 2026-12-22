import { Link, useLoaderData } from 'react-router';
import { Plus, Workflow } from 'lucide-react';
import { listConsumers } from '../consumers.server';
import Meter from '../components/meter';
import PageHeader from '../components/page-header';
import Pager from '../components/pager';
import usePagination from '../hooks/paginate';
import useStoreLink from '../hooks/store';
import { formatNumber, pluralize } from '../../helpers/format';

export const meta = () => [{ title: 'Consumers · event-storage' }];

export async function loader({ request }) {
  const storeName = new URL(request.url).searchParams.get('store') || undefined;
  return { consumers: await listConsumers(storeName) };
}

function ConsumerProgress({ consumer }) {
  const { position, streamLength, consumerName } = consumer;
  if (position === null) {
    return <span className="badge badge--danger">Unreadable</span>;
  }
  const behind = Math.max(0, streamLength - position);
  return behind === 0 ? (
    <span className="badge badge--success">Up to date</span>
  ) : (
    <div style={{ minWidth: 140 }}>
      <Meter value={position} max={streamLength} label={`Progress of ${consumerName}`} />
      <span className="hint num">{pluralize(behind, 'event')} behind</span>
    </div>
  );
}

export default function Consumers() {
  const { consumers } = useLoaderData();
  const storeLink = useStoreLink();
  const { start, end, prevPage, nextPage } = usePagination(consumers.length);
  const createButton = (
    <Link to={storeLink('/consumers/create')} className="btn btn--primary">
      <Plus size={16} aria-hidden="true" /> Create consumer
    </Link>
  );

  return (
    <>
      <PageHeader title="Consumers" actions={consumers.length > 0 && createButton}>
        {pluralize(consumers.length, 'consumer')} in this store
      </PageHeader>

      <section className="card">
        {consumers.length === 0 ? (
          <div className="empty">
            <Workflow size={24} aria-hidden="true" />
            <strong>No consumers yet</strong>
            <span>A consumer follows a stream and derives a state from its events.</span>
            {createButton}
          </div>
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Stream</th>
                    <th className="right">Position</th>
                    <th style={{ width: '25%' }}>Progress</th>
                  </tr>
                </thead>
                <tbody>
                  {consumers.slice(start, end).map((consumer) => (
                    <tr key={consumer.name}>
                      <td className="name">
                        <Link to={storeLink(`/consumers/${encodeURIComponent(consumer.name)}`)}>{consumer.consumerName}</Link>
                      </td>
                      <td>
                        <Link to={storeLink(`/streams/${encodeURIComponent(consumer.streamName)}`)}>{consumer.streamName}</Link>
                      </td>
                      <td className="right num nowrap">
                        {consumer.position === null ? (
                          '—'
                        ) : (
                          <>
                            {formatNumber(consumer.position)}
                            <span className="muted"> / {formatNumber(consumer.streamLength)}</span>
                          </>
                        )}
                      </td>
                      <td>
                        <ConsumerProgress consumer={consumer} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {(prevPage || nextPage) && (
              <Pager prev={prevPage} next={nextPage}>
                Consumers <strong className="num">{start + 1}–{end}</strong> of {formatNumber(consumers.length)}
              </Pager>
            )}
          </>
        )}
      </section>
    </>
  );
}
