import Json from './json';

function InfoBlock({ label, children }) {
  return (
    <div className="stack" style={{ gap: 6 }}>
      <h3>{label}</h3>
      {children}
    </div>
  );
}

function Value({ value }) {
  if (value === null || value === undefined) {
    return <span className="muted">None</span>;
  }
  return <div className="json-box">{typeof value === 'string' ? <pre>{value}</pre> : <Json data={value} />}</div>;
}

export default function StreamInfoPanel({ streamInfo }) {
  const { matcher, indexMetadata, isWriteStream, partitionMetadata } = streamInfo;

  return (
    <section className="card" aria-label="Stream info">
      <div className="card__head">
        <h2>Stream info</h2>
        <span className="badge">{isWriteStream ? 'Write stream' : 'Derived stream'}</span>
      </div>
      <div className="card__body grid-3">
        <InfoBlock label="Matcher">
          <Value value={matcher} />
        </InfoBlock>
        <InfoBlock label="Index metadata">
          <Value value={indexMetadata} />
        </InfoBlock>
        <InfoBlock label="Partition metadata">
          <Value value={partitionMetadata} />
        </InfoBlock>
      </div>
    </section>
  );
}
