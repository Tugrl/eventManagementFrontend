import { useEffect, useMemo, useRef, useState } from "react";

export type SelectBoxOption<T extends string | number = string | number> = {
  value: T;
  label: string;
  description?: string;
  badge?: string;
  disabled?: boolean;
};

type SelectBoxProps<T extends string | number = string | number> = {
  label?: string;
  value: T | "";
  options: SelectBoxOption<T>[];
  placeholder?: string;
  searchable?: boolean;
  disabled?: boolean;
  error?: string;
  onChange: (value: T) => void;
};

export function SelectBox<T extends string | number = string | number>({
  label,
  value,
  options,
  placeholder = "Seçiniz",
  searchable = false,
  disabled = false,
  error,
  onChange,
}: SelectBoxProps<T>) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement | null>(null);

  const selected = useMemo(
    () => options.find((option) => String(option.value) === String(value)),
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("tr-TR");

    if (!normalizedQuery) return options;

    return options.filter((option) => {
      const searchText = `${option.label} ${option.description || ""} ${option.badge || ""}`;
      return searchText.toLocaleLowerCase("tr-TR").includes(normalizedQuery);
    });
  }, [options, query]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (!rootRef.current) return;

      if (!rootRef.current.contains(event.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div ref={rootRef} className="relative">
      {label && <span className="field-label">{label}</span>}

      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          setOpen((prev) => !prev);
        }}
        className={[
          "flex min-h-[46px] w-full items-center justify-between gap-3 rounded-2xl border bg-white px-4 py-3 text-left text-sm shadow-sm transition",
          open
            ? "border-orange-300 ring-4 ring-orange-100"
            : "border-stone-200 hover:border-orange-200",
          disabled ? "cursor-not-allowed bg-stone-100 text-slate-400" : "text-slate-800",
          error ? "border-red-300 ring-4 ring-red-50" : "",
        ].join(" ")}
      >
        <span className="min-w-0">
          {selected ? (
            <>
              <span className="block truncate font-black text-slate-900">
                {selected.label}
              </span>

              {selected.description && (
                <span className="mt-0.5 block truncate text-xs font-bold text-slate-400">
                  {selected.description}
                </span>
              )}
            </>
          ) : (
            <span className="font-bold text-slate-400">{placeholder}</span>
          )}
        </span>

        <span
          className={[
            "shrink-0 rounded-full bg-stone-100 px-2 py-1 text-xs font-black text-slate-500 transition",
            open ? "rotate-180" : "",
          ].join(" ")}
        >
          ↓
        </span>
      </button>

      {error && <p className="mt-1 text-xs font-bold text-red-600">{error}</p>}

      {open && (
        <div className="absolute left-0 right-0 z-40 mt-2 overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-2xl">
          {searchable && (
            <div className="border-b border-stone-100 p-3">
              <input
                className="input"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Ara..."
                autoFocus
              />
            </div>
          )}

          <div className="max-h-72 overflow-y-auto p-2">
            {filteredOptions.length === 0 ? (
              <div className="rounded-2xl px-4 py-6 text-center text-sm font-bold text-slate-400">
                Sonuç bulunamadı.
              </div>
            ) : (
              filteredOptions.map((option) => {
                const active = String(option.value) === String(value);

                return (
                  <button
                    key={String(option.value)}
                    type="button"
                    disabled={option.disabled}
                    onClick={() => {
                      if (option.disabled) return;
                      onChange(option.value);
                      setOpen(false);
                      setQuery("");
                    }}
                    className={[
                      "flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left transition",
                      active
                        ? "bg-orange-50 text-orange-700"
                        : "text-slate-700 hover:bg-stone-50",
                      option.disabled ? "cursor-not-allowed opacity-50" : "",
                    ].join(" ")}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-black">
                        {option.label}
                      </span>

                      {option.description && (
                        <span className="mt-0.5 block truncate text-xs font-bold text-slate-400">
                          {option.description}
                        </span>
                      )}
                    </span>

                    {option.badge && (
                      <span className="shrink-0 rounded-full bg-stone-100 px-2 py-1 text-xs font-black text-slate-500">
                        {option.badge}
                      </span>
                    )}

                    {active && !option.badge && (
                      <span className="shrink-0 rounded-full bg-orange-500 px-2 py-1 text-xs font-black text-white">
                        Seçili
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}