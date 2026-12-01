import { useState } from 'react';
import { ExternalLink, RotateCcw, X } from 'lucide-react';
import type { SheetSourcesConfig } from '../types/schedule';
import { DEFAULT_DEMO_SHEET_URL } from '../data/sampleData';
import { normalizeGoogleSheetsUrlClient } from '../utils/csvParser';

interface SourcesModalProps {
  config: SheetSourcesConfig;
  onSave: (nextCurrentUrl: string, nextPreviousUrl: string) => void;
  onUseDemoData: () => void;
  onClose: () => void;
}

export function SourcesModal({
  config,
  onSave,
  onUseDemoData,
  onClose,
}: SourcesModalProps) {
  const [currentUrl, setCurrentUrl] = useState(config.currentUrl);
  const [previousUrl, setPreviousUrl] = useState(config.previousUrl);

  const normalizedCurrent = currentUrl.trim() ? normalizeGoogleSheetsUrlClient(currentUrl) : '';
  const normalizedPrevious = previousUrl.trim() ? normalizeGoogleSheetsUrlClient(previousUrl) : '';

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
        className="bg-white border border-slate-300 rounded-md shadow-xl w-full max-w-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <h2 id="sources-modal-title" className="text-sm font-bold text-slate-900">
            Źródła danych — Arkusze Google Sheets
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
          <div className="bg-slate-50 border border-slate-200 rounded p-3 text-slate-700 space-y-1">
            <p className="font-semibold text-slate-900">Obsługiwane formaty linków:</p>
            <p>
              Możesz wkleić bezpośrednio link z opcji <strong>Plik → Udostępnij → Opublikuj w internecie (CSV)</strong>
              {' '}lub standardowy adres arkusza z paska przeglądarki (<code className="font-mono-tabular bg-slate-200/70 px-1 rounded">.../edit?gid=...</code>).
              Aplikacja automatycznie mapuje kolumny: <strong>C</strong> (Klient), <strong>D</strong> (Opis), <strong>E</strong> (Nr ST), <strong>G</strong> (Wydanie dok.), <strong>H</strong> (Zakończenie), <strong>O</strong> (Status = „produkcja”), <strong>R</strong> (Wysyłka).
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="current-sheet-url" className="font-semibold text-slate-800">
                Bieżący Plan Produkcji (URL)
              </label>
              <button
                type="button"
                onClick={() => setCurrentUrl(DEFAULT_DEMO_SHEET_URL)}
                className="text-[11px] font-medium text-blue-700 hover:text-blue-900 flex items-center gap-1 cursor-pointer"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Wstaw link z Planu 2026</span>
              </button>
            </div>
            <input
              id="current-sheet-url"
              type="url"
              value={currentUrl}
              onChange={(e) => setCurrentUrl(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/.../edit?gid=... lub .../pub?output=csv"
              className="w-full h-8 px-2.5 text-xs font-mono-tabular border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:border-slate-600"
            />
            {normalizedCurrent && normalizedCurrent !== currentUrl.trim() && (
              <p className="text-[11px] text-slate-500 font-mono-tabular truncate">
                CSV: {normalizedCurrent}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="previous-sheet-url" className="block font-semibold text-slate-800">
              Poprzedni Plan Produkcji (URL, opcjonalnie — na przełom roku)
            </label>
            <input
              id="previous-sheet-url"
              type="url"
              value={previousUrl}
              onChange={(e) => setPreviousUrl(e.target.value)}
              placeholder="Opcjonalny link do arkusza z poprzedniego roku"
              className="w-full h-8 px-2.5 text-xs font-mono-tabular border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:border-slate-600"
            />
            {normalizedPrevious && normalizedPrevious !== previousUrl.trim() && (
              <p className="text-[11px] text-slate-500 font-mono-tabular truncate">
                CSV: {normalizedPrevious}
              </p>
            )}
            <p className="text-[11px] text-slate-500">
              Gdy oba arkusze są uzupełnione, zlecenia ze statusem „produkcja” są łączone i deduplikowane po Nr Zlecenia ST (bieżący arkusz ma pierwszeństwo).
            </p>
          </div>

          <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onUseDemoData();
              }}
              className="h-8 px-3 flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Przywróć dane przykładowe</span>
            </button>

            <div className="flex items-center gap-2">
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
          </div>
        </form>
      </div>
    </div>
  );
}
