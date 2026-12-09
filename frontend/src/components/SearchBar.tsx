import React, { useEffect, useState } from 'react';
import { Search, Loader2, X, Sprout } from 'lucide-react';

interface SearchBarProps {
  value: string;
  onChange: (val: string) => void;
  onSearch: (query: string) => void;
  isLoading: boolean;
}

const EXAMPLES = ['Curcuma longa', 'Rosmarinus officinalis', 'Ginkgo biloba', 'Withania somnifera'];

export const SearchBar: React.FC<SearchBarProps> = ({ value, onChange, onSearch, isLoading }) => {
  const [inputVal, setInputVal] = useState(value);

  useEffect(() => {
    setInputVal(value);
  }, [value]);

  const submit = (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || isLoading) return;
    onSearch(trimmed);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submit(inputVal);
  };

  const handleExample = (q: string) => {
    setInputVal(q);
    onChange(q);
    submit(q);
  };

  return (
    <div className="search">
      <form onSubmit={handleSubmit} role="search">
        <div id="tour-search-input" className="search-field">
          <label>
            <Sprout size={22} aria-hidden="true" />
            <span className="visually-hidden">Plant name</span>
            <input
              id="botanical-search-input"
              type="search"
              className="search-input"
              placeholder="Scientific name, e.g. Curcuma longa"
              value={inputVal}
              autoComplete="off"
              spellCheck={false}
              maxLength={200}
              onChange={(e) => {
                setInputVal(e.target.value);
                onChange(e.target.value);
              }}
            />
            {inputVal && !isLoading && (
              <button
                type="button"
                className="search-clear"
                onClick={() => {
                  setInputVal('');
                  onChange('');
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
        </div>
      </form>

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
