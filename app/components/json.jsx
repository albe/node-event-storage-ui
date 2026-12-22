import JsonViewModule from 'react18-json-view';
import 'react18-json-view/src/style.css';

const JsonView = JsonViewModule.default ?? JsonViewModule;

export default function Json({ data, collapsed = false }) {
  return (
    <JsonView
      src={data}
      collapsed={collapsed}
      collapseStringsAfterLength={300}
      displaySize={collapsed === false ? false : 'collapsed'}
      className="json"
    />
  );
}
