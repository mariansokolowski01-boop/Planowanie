import { useState } from 'react';
import { CalendarPlus, X } from 'lucide-react';

interface NewYearModalProps {
  currentYear: number;
  previousSavedYear: number;
  existingCurrentUrl: string;
  onConfirmNewYearUrl: (newCurrentUrl: string) => void;
  onLater: () => void;
}

export function NewYearModal({
  currentYear,
  previousSavedYear,
  existingCurrentUrl,
  onConfirmNewYearUrl,
  onLater,
}: NewYearModalProps) {
  const [newUrl, setNewUrl] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUrl.trim()) return;
    onConfirmNewYearUrl(newUrl.trim());
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-year-modal-title"
    >
      <div className="bg-white border border-slate-300 rounded-md shadow-xl w-full max-w-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-amber-50">
          <div className="flex items-center gap-2">
            <CalendarPlus className="w-4 h-4 text-amber-700" />
            <h2 id="new-year-modal-title" className="text-sm font-bold text-slate-900">
              Nowy rok kalendarzowy ({currentYear}) — Plan Produkcji
            </h2>
          </div>
          <button
            type="button"
            onClick={onLater}
            aria-label="Przypomnij później"
            className="text-slate-400 hover:text-slate-700 p-1 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3 text-xs">
          <p className="text-slate-700 leading-relaxed">
            Wykryto zmianę roku z <strong>{previousSavedYear}</strong> na <strong>{currentYear}</strong>.
            Wklej link do nowego arkusza <strong>Plan Produkcji {currentYear}</strong>.
          </p>

          {existingCurrentUrl && (
            <p className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded p-2.5">
              Dotychczasowy arkusz zostanie automatycznie zachowany jako <strong>Poprzedni Plan Produkcji</strong>,
              dzięki czemu otwarte zlecenia z przełomu roku nie znikną z harmonogramu.
            </p>
          )}

          <div className="space-y-1">
            <label htmlFor="new-year-sheet-url" className="block font-semibold text-slate-800">
              Link do Planu Produkcji {currentYear} (Google Sheets)
            </label>
            <input
              id="new-year-sheet-url"
              type="url"
              required
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/.../edit?gid=..."
              className="w-full h-8 px-2.5 text-xs font-mono-tabular border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:border-slate-600"
            />
          </div>

          <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onLater}
              className="h-8 px-3 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded cursor-pointer"
            >
              Później
            </button>
            <button
              type="submit"
              className="h-8 px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded cursor-pointer"
            >
              Zapisz nowy arkusz
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
