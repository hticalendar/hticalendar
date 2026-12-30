import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import type { CountryCode } from 'libphonenumber-js';
import {
  countryCodeToFlag,
  getAllCountryOptions,
  normalizePhoneToE164,
  type CountryOption,
} from '../lib/validation';

interface PhoneInputProps {
  country: CountryCode;
  nationalNumber: string;
  onChange: (next: { country: CountryCode; nationalNumber: string; e164: string; valid: boolean }) => void;
  disabled?: boolean;
  error?: string;
}

const PINNED_CODES: CountryCode[] = ['PK', 'AE', 'SA', 'GB', 'US', 'CA', 'IN', 'TR', 'DE', 'AU'];

export function PhoneInput({ country, nationalNumber, onChange, disabled, error }: PhoneInputProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const wrapRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const countries = useMemo(() => getAllCountryOptions(), []);
  const selected = useMemo<CountryOption>(
    () => countries.find((c) => c.code === country) || { code: 'PK', name: 'Pakistan', dialCode: '+92' },
    [countries, country]
  );

  const filteredCountries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) {
      const pinned = PINNED_CODES.map((code) => countries.find((c) => c.code === code)).filter(
        (c): c is CountryOption => Boolean(c)
      );
      const rest = countries.filter((c) => !PINNED_CODES.includes(c.code));
      return [...pinned, ...rest];
    }
    return countries.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.dialCode.includes(q)
    );
  }, [countries, search]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    setTimeout(() => searchRef.current?.focus(), 20);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const handleCountrySelect = (option: CountryOption) => {
    setOpen(false);
    setSearch('');
    const normalized = normalizePhoneToE164(nationalNumber, option.code);
    onChange({
      country: option.code,
      nationalNumber,
      e164: normalized.e164,
      valid: normalized.valid,
    });
  };

  const handleNumberChange = (val: string) => {
    // Allow pasting full international number with + dial code
    const normalized = normalizePhoneToE164(val, country);
    const nextCountry = val.trim().startsWith('+') && normalized.country ? normalized.country : country;
    onChange({
      country: nextCountry,
      nationalNumber: val,
      e164: normalized.e164,
      valid: normalized.valid,
    });
  };

  const preview = useMemo(() => {
    if (!nationalNumber.trim()) return null;
    return normalizePhoneToE164(nationalNumber, country);
  }, [nationalNumber, country]);

  return (
    <div ref={wrapRef} className="relative">
      <div
        className={`flex items-stretch rounded-lg border bg-white transition-colors ${
          error
            ? 'border-[#D92228] focus-within:ring-2 focus-within:ring-[#D92228]/20'
            : 'border-[#D5DBE5] focus-within:border-[#232C8A] focus-within:ring-2 focus-within:ring-[#232C8A]/15'
        } ${disabled ? 'bg-[#F6F7F9] opacity-80' : ''}`}
      >
        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen((prev) => !prev)}
          className="flex items-center gap-1.5 px-3 py-2 border-r border-[#E2E6EC] text-sm text-[#181E2E] hover:bg-[#F6F7F9] rounded-l-lg shrink-0 whitespace-nowrap disabled:hover:bg-transparent"
          aria-label="Select country code"
        >
          <span className="text-base leading-none" aria-hidden="true">
            {countryCodeToFlag(selected.code)}
          </span>
          <span className="font-mono text-xs font-medium tabular-nums text-[#334155]">
            {selected.dialCode}
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-[#7B8599]" />
        </button>
        <input
          type="tel"
          value={nationalNumber}
          disabled={disabled}
          onChange={(e) => handleNumberChange(e.target.value)}
          placeholder="300 1234567 or +44 7700 900077"
          className="w-full px-3 py-2 text-sm font-mono tabular-nums text-[#181E2E] placeholder:text-[#98A2B3] bg-transparent focus:outline-none rounded-r-lg"
          autoComplete="tel"
        />
      </div>

      {open && !disabled && (
        <div className="absolute left-0 top-full mt-1.5 z-50 w-72 bg-white border border-[#D5DBE5] rounded-xl shadow-lg overflow-hidden">
          <div className="p-2 border-b border-[#EDF0F4]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#7B8599] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                ref={searchRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search country or code..."
                className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-[#F6F7F9] border border-[#E2E6EC] rounded-md text-[#181E2E] placeholder:text-[#7B8599] focus:outline-none focus:border-[#232C8A]"
              />
            </div>
          </div>
          <div className="max-h-60 overflow-y-auto divide-y divide-[#F6F7F9]">
            {filteredCountries.length === 0 ? (
              <div className="px-3 py-4 text-xs text-[#7B8599] text-center">No matching countries</div>
            ) : (
              filteredCountries.map((option) => {
                const isSelected = option.code === country;
                return (
                  <button
                    key={option.code}
                    type="button"
                    onClick={() => handleCountrySelect(option)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors ${
                      isSelected
                        ? 'bg-[#EEF0FA] text-[#1E2677] font-medium'
                        : 'text-[#181E2E] hover:bg-[#F6F7F9]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="text-sm leading-none shrink-0" aria-hidden="true">
                        {countryCodeToFlag(option.code)}
                      </span>
                      <span className="truncate">{option.name}</span>
                    </span>
                    <span className="font-mono tabular-nums text-[#586276] shrink-0">
                      {option.dialCode}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {error ? (
        <p className="mt-1 text-xs text-[#D92228]">{error}</p>
      ) : preview?.e164 ? (
        <p className="mt-1 text-[11px] font-mono tabular-nums text-[#586276]">
          Saved as {preview.e164} · {selected.name}
        </p>
      ) : (
        <p className="mt-1 text-[11px] text-[#7B8599]">
          Select any country code or paste a full number starting with +
        </p>
      )}
    </div>
  );
}
