import { useEffect, useState } from 'react';
import {
  Link,
  Links,
  Meta,
  NavLink,
  Outlet,
  Scripts,
  ScrollRestoration,
  isRouteErrorResponse,
  useLoaderData,
  useLocation,
  useNavigate,
  useNavigation,
  useRouteError
} from 'react-router';
import {
  CircleAlert,
  Database,
  LayoutDashboard,
  Layers,
  Lock,
  Menu,
  Search,
  SquarePen,
  Workflow
} from 'lucide-react';
import appCss from './styles/app.css?url';
import { getActiveStoreName, getStoreLockStatus, listStores } from '../eventstore';
import ThemeSwitch from './components/theme-switch';
import useHydrated from './hooks/hydrated';
import useStoreLink from './hooks/store';

export const links = () => [
  { rel: 'stylesheet', href: appCss },
  { rel: 'icon', href: '/favicon.ico' }
];

export async function loader({ request }) {
  const url = new URL(request.url);
  const storeNameOverride = url.searchParams.get('store') || undefined;
  const theme = /(?:^|;\s*)theme=(light|dark)(?:;|$)/.exec(request.headers.get('Cookie') ?? '')?.[1] ?? null;
  return {
    stores: listStores(),
    activeStore: getActiveStoreName(storeNameOverride),
    storeLocked: getStoreLockStatus(storeNameOverride),
    theme
  };
}

export const meta = () => [{ title: 'event-storage-ui' }];

function Document({ theme, children }) {
  const hydrated = useHydrated();

  return (
    <html lang="en" data-theme={theme ?? undefined} data-hydrated={hydrated ? '' : undefined}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

function Brand() {
  const storeLink = useStoreLink();
  return (
    <Link to={storeLink('/')} className="brand">
      <img alt="" src="/icon.svg" />
      event-storage
    </Link>
  );
}

function StoreSection({ stores, activeStore, storeLocked }) {
  const navigate = useNavigate();

  return (
    <div className="store">
      {stores.length > 1 ? (
        <select
          className="select"
          value={activeStore}
          // Streams and consumers differ between stores, so switching always starts at the dashboard.
          onChange={(event) => navigate(`/?${new URLSearchParams({ store: event.target.value })}`)}
          aria-label="Select store"
        >
          {stores.map((store) => (
            <option key={store} value={store}>
              {store}
            </option>
          ))}
        </select>
      ) : (
        <div className="store__name">
          <Database size={16} aria-hidden="true" />
          {activeStore}
        </div>
      )}
      {storeLocked && (
        <div className="store__lock">
          <Lock size={14} aria-hidden="true" />
          Read-only, another process holds the write lock
        </div>
      )}
    </div>
  );
}

export default function App() {
  const { stores, activeStore, storeLocked, theme: initialTheme } = useLoaderData();
  const [theme, setTheme] = useState(initialTheme);
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const navigation = useNavigation();
  const storeLink = useStoreLink();

  useEffect(() => setMenuOpen(false), [location]);

  const navItems = [
    { to: '/', label: 'Dashboard', Icon: LayoutDashboard, end: true },
    { to: '/streams', label: 'Streams', Icon: Layers },
    { to: '/query', label: 'Query', Icon: Search },
    { to: '/consumers', label: 'Consumers', Icon: Workflow },
    !storeLocked && { to: '/commit-events', label: 'Commit events', Icon: SquarePen }
  ].filter(Boolean);

  return (
    <Document theme={theme}>
      <a className="skip-link" href="#content">
        Skip to content
      </a>
      {navigation.state !== 'idle' && <div className="nav-progress" role="progressbar" aria-label="Loading" />}
      <div className="shell">
        {menuOpen && (
          <button type="button" className="scrim" aria-label="Close menu" onClick={() => setMenuOpen(false)} />
        )}
        <aside
          id="sidebar"
          className={`sidebar${menuOpen ? ' is-open' : ''}`}
          onKeyDown={(event) => event.key === 'Escape' && setMenuOpen(false)}
        >
          <Brand />
          <StoreSection stores={stores} activeStore={activeStore} storeLocked={storeLocked} />
          <nav className="nav" aria-label="Main">
            {navItems.map(({ to, label, Icon, end }) => (
              <NavLink key={to} to={storeLink(to)} end={end}>
                <Icon size={18} aria-hidden="true" />
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="sidebar__foot">
            <ThemeSwitch theme={theme} onChange={setTheme} />
          </div>
        </aside>

        <div className="main">
          <div className="mobile-bar">
            <Brand />
            <button
              type="button"
              className="btn btn--quiet btn--icon"
              aria-label="Open menu"
              aria-controls="sidebar"
              onClick={() => setMenuOpen(true)}
            >
              <Menu size={20} aria-hidden="true" />
            </button>
          </div>
          <main id="content" className="content">
            <Outlet />
          </main>
        </div>
      </div>
    </Document>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;

  return (
    <Document>
      <title>{notFound ? 'Page not found' : 'Something went wrong'}</title>
      <main className="content">
        <div className="card empty">
          <CircleAlert size={24} aria-hidden="true" />
          <strong>{notFound ? 'Page not found' : 'This page could not be loaded'}</strong>
          <span>{notFound ? 'The address does not exist.' : error?.message || 'Check the server log for details.'}</span>
          <a href="/" className="btn">
            Back to the dashboard
          </a>
        </div>
      </main>
    </Document>
  );
}
