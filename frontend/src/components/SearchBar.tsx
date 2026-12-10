import React, { useEffect, useId, useRef, useState } from 'react';
import { Search, Loader2, X } from 'lucide-react';
import { suggestPlantNames, type NameSuggestion } from '../api/plantNames';

interface SearchBarProps {
  value: string;
  onChange: (val: string) => void;
  onSearch: (query: string) => void;
  isLoading: boolean;
}

const EXAMPLES = ['Curcuma longa', 'Rosmarinus officinalis', 'Ginkgo biloba', 'Withania somnifera'];
const DEBOUNCE_MS = 180;

export const SearchBar: React.FC<SearchBarProps> = ({ value, onChange, onSearch, isLoading }) => {
  const [inputVal, setInputVal] = useState(value);
  const [suggestions, setSuggestions] = useState<NameSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const optionId = (i: number) => `${listId}-opt-${i}`;
  // Only fetch suggestions for what the user types, not for a value set by a pick or an example
  const typedRef = useRef(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setInputVal(value);
  }, [value]);

  useEffect(() => {
    if (!typedRef.current) return;
    const q = inputVal.trim();
    if (q.length < 2) {
      setSuggestions([]);
      setOpen(false);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const results = await suggestPlantNames(q, controller.signal, 8, (early) => {
          setSuggestions(early);
          setActive(-1);
          setOpen(true);
        });
        // Common-name matches may reorder the list: keep the highlighted plant highlighted
        setSuggestions((prev) => {
          setActive((i) => (i >= 0 && prev[i] ? results.findIndex((r) => r.scientificName === prev[i].scientificName) : -1));
          return results;
        });
        setOpen(results.length > 0);
      } catch {
        /* aborted or offline: no suggestions */
      }
    }, DEBOUNCE_MS);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [inputVal]);

  // Close when focus or a click goes elsewhere
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  const closeList = () => {
    setOpen(false);
    setActive(-1);
  };

  const submit = (q: string) => {
    const trimmed = q.trim();
    closeList();
    if (!trimmed || isLoading) return;
    onSearch(trimmed);
  };

  const setValueWithoutSuggesting = (q: string) => {
    typedRef.current = false;
    setInputVal(q);
    onChange(q);
  };

  const pick = (s: NameSuggestion) => {
    setValueWithoutSuggesting(s.scientificName);
    submit(s.scientificName);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (open && active >= 0 && suggestions[active]) {
      pick(suggestions[active]);
      return;
    }
    submit(inputVal);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      if (!suggestions.length) return;
      e.preventDefault();
      if (!open) setOpen(true);
      setActive((i) => (i + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      if (!open || !suggestions.length) return;
      e.preventDefault();
      setActive((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
    } else if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        closeList();
      }
    } else if (e.key === 'Tab') {
      closeList();
    }
  };

  const handleExample = (q: string) => {
    setValueWithoutSuggesting(q);
    submit(q);
  };

  const showList = open && suggestions.length > 0;

  return (
    <div className="search">
      <form onSubmit={handleSubmit} role="search">
        <div id="tour-search-input" className="search-field" ref={wrapRef}>
          <label>
            <span className="visually-hidden">Plant name</span>
            <input
              id="botanical-search-input"
              type="search"
              className="search-input"
              placeholder="Plant name, e.g. Curcuma longa or turmeric"
              value={inputVal}
              autoComplete="off"
              spellCheck={false}
              maxLength={200}
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={showList}
              aria-controls={listId}
              aria-activedescendant={showList && active >= 0 ? optionId(active) : undefined}
              onKeyDown={handleKeyDown}
              onFocus={() => suggestions.length > 0 && typedRef.current && setOpen(true)}
              onChange={(e) => {
                typedRef.current = true;
                setInputVal(e.target.value);
                onChange(e.target.value);
              }}
            />
            {inputVal && !isLoading && (
              <button
                type="button"
                className="search-clear"
                onClick={() => {
                  setValueWithoutSuggesting('');
                  setSuggestions([]);
                  closeList();
                }}
                aria-label="Clear search"
              >
                <X size={18} />
              </button>
            )}
          </label>
          <button
            id="botanical-search-button"
            type="submit"
            className="btn btn-primary"
            disabled={isLoading || !inputVal.trim()}
          >
            {isLoading ? (
              <>
                <Loader2 size={18} className="spin" aria-hidden="true" />
                Mapping…
              </>
            ) : (
              <>
                <Search size={18} aria-hidden="true" />
                Map the literature
              </>
            )}
          </button>

          <ul id={listId} role="listbox" aria-label="Plant name suggestions" className="suggestions" hidden={!showList}>
            {suggestions.map((s, i) => (
              <li
                key={`${s.scientificName}-${i}`}
                id={optionId(i)}
                role="option"
                aria-selected={i === active}
                className={`suggestion${i === active ? ' is-active' : ''}`}
                // Keep focus in the input so the list doesn't close before the click lands
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(s)}
              >
                {s.matchedCommonName ? (
                  <span className="suggestion-main">
                    {s.matchedCommonName}
                    <span className="suggestion-sci">
                      {' '}
                      <span className="binomial">{s.scientificName}</span>
                    </span>
                  </span>
                ) : (
                  <span className="suggestion-main binomial">{s.scientificName}</span>
                )}
                <span className="suggestion-meta">
                  {s.acceptedName ? (
                    <>
                      Synonym of <span className="binomial">{s.acceptedName}</span>
                    </>
                  ) : (
                    [s.rank === 'genus' ? 'Genus' : null, s.family].filter(Boolean).join(', ')
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </form>

      <p className="visually-hidden" aria-live="polite">
        {showList ? `${suggestions.length} suggestions. Use the up and down arrows to choose.` : ''}
      </p>

      <div className="search-examples">
        <span>Try</span>
        {EXAMPLES.map((name) => (
          <button
            key={name}
            type="button"
            className="example-chip"
            disabled={isLoading}
            onClick={() => handleExample(name)}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
};
