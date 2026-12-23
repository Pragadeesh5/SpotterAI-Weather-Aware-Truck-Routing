import { useEffect, useId, useRef, useState } from 'react';
import { Loader2, MapPin, Search, X } from 'lucide-react';
import { autocompleteLocations } from '../services/api';
import type { LocationOption } from '../types/routing';

interface LocationAutocompleteProps {
  label: string;
  placeholder: string;
  value: LocationOption | null;
  inputText: string;
  onInputChange: (text: string) => void;
  onSelect: (option: LocationOption) => void;
  onClear: () => void;
  error?: string;
}

export function LocationAutocomplete({
  label,
  placeholder,
  value,
  inputText,
  onInputChange,
  onSelect,
  onClear,
  error,
}: LocationAutocompleteProps) {
  const inputId = useId();
  const listId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const [options, setOptions] = useState<LocationOption[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [searchError, setSearchError] = useState<string | null>(null);
  const skipNextFetchRef = useRef(false);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }
    const q = inputText.trim();
    if (q.length < 2) {
      setOptions([]);
      setSearchError(null);
      setIsLoading(false);
      return;
    }
    // Avoid searching when input already matches selected option
    if (value && (value.display_name === q || value.name === q)) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsLoading(true);
      setSearchError(null);
      try {
        const res = await autocompleteLocations(q, controller.signal);
        setOptions(res);
        setActiveIndex(res.length > 0 ? 0 : -1);
        setIsOpen(true);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setSearchError('Geocoding unavailable');
          setOptions([]);
        }
      } finally {
        setIsLoading(false);
      }
    }, 320);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [inputText, value]);

  const handleChoose = (opt: LocationOption) => {
    skipNextFetchRef.current = true;
    onSelect(opt);
    setIsOpen(false);
    setOptions([]);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || options.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % options.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + options.length) % options.length);
    } else if (e.key === 'Enter' && activeIndex >= 0) {
      e.preventDefault();
      handleChoose(options[activeIndex]);
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <label htmlFor={inputId} className="mb-1.5 block text-xs font-medium text-slate-300">
        {label}
      </label>
      <div className="relative flex items-center">
        <Search className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
          value={inputText}
          onChange={(e) => onInputChange(e.target.value)}
          onFocus={() => {
            if (options.length > 0) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={`w-full rounded-xl border bg-[#0E1627] py-2.5 pl-9 pr-9 text-sm text-slate-100 placeholder-slate-500 transition focus:outline-none focus:ring-2 ${
            error
              ? 'border-red-500/60 focus:border-red-400 focus:ring-red-500/25'
              : 'border-slate-700/70 focus:border-emerald-400/70 focus:ring-emerald-500/20'
          }`}
        />
        {isLoading ? (
          <Loader2 className="absolute right-3 h-4 w-4 animate-spin text-emerald-400" />
        ) : (
          inputText && (
            <button
              type="button"
              onClick={() => {
                onClear();
                setOptions([]);
                setIsOpen(false);
              }}
              aria-label={`Clear ${label}`}
              className="absolute right-2.5 rounded p-0.5 text-slate-500 transition hover:bg-slate-800 hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )
        )}
      </div>

      {error && <p className="mt-1 text-xs text-red-400">{error}</p>}
      {searchError && !error && <p className="mt-1 text-xs text-amber-400">{searchError}</p>}

      {isOpen && options.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-40 mt-1.5 max-h-60 w-full overflow-y-auto rounded-xl border border-slate-700/80 bg-[#101829]/98 p-1.5 shadow-2xl backdrop-blur-md"
        >
          {options.map((opt, idx) => (
            <li key={opt.id ?? `${opt.lat}-${opt.lon}-${idx}`} role="option" aria-selected={idx === activeIndex}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleChoose(opt);
                }}
                onMouseEnter={() => setActiveIndex(idx)}
                className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition ${
                  idx === activeIndex
                    ? 'bg-emerald-500/15 text-white'
                    : 'text-slate-200 hover:bg-slate-800/80'
                }`}
              >
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{opt.name}</div>
                  {opt.subtitle && (
                    <div className="truncate text-xs text-slate-400">{opt.subtitle}</div>
                  )}
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
