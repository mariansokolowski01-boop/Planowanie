import { useState } from 'react';
import { X } from 'lucide-react';
import type { SheetSourcesConfig } from '../types/schedule';

interface SourcesModalProps {
  config: SheetSourcesConfig;
  onSave: (nextCurrentUrl: string, nextPreviousUrl: string) => void;
  onClose: () => void;
}

export function SourcesModal({
  config,
  onSave,
  onClose,
}: SourcesModalProps) {
  const [currentUrl, setCurrentUrl] = useState(config.currentUrl);
  const [previousUrl, setPreviousUrl] = useState(config.previousUrl);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(currentUrl.trim(), previousUrl.trim());
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sources-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-300 rounded-md shadow-xl w-full max-w-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <h2 id="sources-modal-title" className="text-sm font-bold text-slate-900">
            Źródła danych — Google Sheets
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zamknij okno"
            className="text-slate-400 hover:text-slate-700 p-1 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4 text-xs">
          <div className="space-y-1.5">
            <label htmlFor="current-sheet-url" className="block font-semibold text-slate-800">
              Bieżący Plan Produkcji (URL)
            </label>
            <input
              id="current-sheet-url"
              type="url"
              value={currentUrl}
              onChange={(e) => setCurrentUrl(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/..."
              className="w-full h-8 px-2.5 text-xs font-mono-tabular border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:border-slate-600"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="previous-sheet-url" className="block font-semibold text-slate-800">
              Poprzedni Plan Produkcji (URL)
            </label>
            <input
              id="previous-sheet-url"
              type="url"
              value={previousUrl}
              onChange={(e) => setPreviousUrl(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/..."
              className="w-full h-8 px-2.5 text-xs font-mono-tabular border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:border-slate-600"
            />
          </div>

          <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded cursor-pointer"
            >
              Anuluj
            </button>
            <button
              type="submit"
              className="h-8 px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded cursor-pointer"
            >
              Zapisz i pobierz dane
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
