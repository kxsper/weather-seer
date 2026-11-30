import { useEffect, useRef, useState } from 'react';
import { searchPlaces } from '../api';
import { flagEmoji } from '../lib/weather';
import type { GeoResult, SelectedPlace } from '../types';

interface SearchBarProps {
  onSelect: (place: SelectedPlace) => void;
  onLocate: () => void;
  locating: boolean;
}

export function SearchBar({ onSelect, onLocate, locating }: SearchBarProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeoResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(-1);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const value = query.trim();
    if (value.length < 2) {
      setResults([]);
      setOpen(false);
      setLoading(false);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    setLoading(true);

    const timer = window.setTimeout(() => {
      searchPlaces(value, controller.signal)
        .then((found) => {
          if (cancelled) return;
          setResults(found);
          setOpen(true);
          setActive(-1);
        })
        .catch((error: unknown) => {
          if (cancelled) return;
          if (!(error instanceof DOMException && error.name === 'AbortError')) {
            setResults([]);
            setOpen(true);
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 320);

    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timer);
      setLoading(false);
    };
  }, [query]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target?.isContentEditable;
      if (event.key === '/' && !typing) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const choose = (result: GeoResult) => {
    onSelect({
      lat: result.latitude,
      lon: result.longitude,
      name: result.name,
      detail: [result.admin1, result.country].filter(Boolean).join(', '),
      country: result.country,
      countryCode: result.countryCode,
    });
    setQuery(result.name);
    setResults([]);
    setOpen(false);
    setActive(-1);
    inputRef.current?.blur();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      setOpen(false);
      inputRef.current?.blur();
      return;
    }
    if (!open || results.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((value) => (value + 1) % results.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((value) => (value <= 0 ? results.length - 1 : value - 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      choose(results[active >= 0 ? active : 0]);
    }
  };

  const showDropdown = open && query.trim().length >= 2;

  return (
    <div className="search" ref={wrapRef}>
      <div className={`search__field ${showDropdown ? 'is-open' : ''}`}>
        <span className="search__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <circle cx="11" cy="11" r="6.5" />
            <path d="m16 16 4.2 4.2" />
          </svg>
        </span>
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onFocus={() => results.length > 0 && setOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder="Найти город или место…"
          aria-label="Поиск города или места"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
        />
        {loading && <span className="search__spinner" aria-hidden="true" />}
        {!loading && query && (
          <button
            type="button"
            className="search__clear"
            aria-label="Очистить поиск"
            onClick={() => {
              setQuery('');
              setResults([]);
              inputRef.current?.focus();
            }}
          >
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        )}
        <span className="search__divider" aria-hidden="true" />
        <button
          type="button"
          className={`search__locate ${locating ? 'is-busy' : ''}`}
          onClick={onLocate}
          title="Моё местоположение"
          aria-label="Определить моё местоположение"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <circle cx="12" cy="12" r="3" />
            <circle cx="12" cy="12" r="7.5" />
            <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22" />
          </svg>
        </button>
      </div>

      {showDropdown && (
        <div className="search__dropdown" role="listbox" aria-label="Результаты поиска">
          {results.length === 0 && !loading && (
            <p className="search__empty">Ничего не нашлось. Попробуйте другое название.</p>
          )}
          {results.map((result, index) => (
            <button
              key={`${result.id ?? result.name}-${result.latitude}-${index}`}
              type="button"
              role="option"
              aria-selected={index === active}
              className={`search__result ${index === active ? 'is-active' : ''}`}
              onMouseEnter={() => setActive(index)}
              onClick={() => choose(result)}
            >
              <span className="search__flag" aria-hidden="true">
                {flagEmoji(result.countryCode) || '•'}
              </span>
              <span className="search__result-text">
                <span className="search__result-name">{result.name}</span>
                <span className="search__result-detail">
                  {[result.admin1, result.country].filter(Boolean).join(', ')}
                </span>
              </span>
              {result.population ? (
                <span className="search__population">
                  {new Intl.NumberFormat('ru-RU', { notation: 'compact' }).format(result.population)}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
