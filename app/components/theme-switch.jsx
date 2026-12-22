import { Monitor, Moon, Sun } from 'lucide-react';

const THEMES = [
  { value: null, label: 'System theme', Icon: Monitor },
  { value: 'light', label: 'Light theme', Icon: Sun },
  { value: 'dark', label: 'Dark theme', Icon: Moon }
];

/** Lets the user pick a theme. The choice is kept in a cookie, so that the server renders the right one. */
export default function ThemeSwitch({ theme, onChange }) {
  function select(value) {
    document.cookie = value
      ? `theme=${value}; path=/; max-age=31536000; samesite=lax`
      : 'theme=; path=/; max-age=0; samesite=lax';
    onChange(value);
  }

  return (
    <div className="segmented" role="group" aria-label="Theme">
      {THEMES.map(({ value, label, Icon }) => (
        <button key={label} type="button" title={label} aria-label={label} aria-pressed={theme === value} onClick={() => select(value)}>
          <Icon size={15} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
