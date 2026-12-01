import React, {useState} from 'react';
import {Download, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{compact?: boolean}> = ({compact = false}) => {
  const {isInstallable, isInstalled, isIOS, isAndroid, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-black hover:bg-emerald-400 active:scale-[0.98] transition whitespace-nowrap shrink-0 min-h-[40px]"
      >
        <Download className="w-4 h-4" />
        <span>{compact ? 'Install' : 'Install App'}</span>
      </button>
    );
  }

  if (isIOS || isAndroid) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-[#14181F] px-3 py-2 text-xs font-medium text-slate-200 hover:border-white/25 transition whitespace-nowrap shrink-0 min-h-[40px]"
        >
          <Download className="w-3.5 h-3.5 text-emerald-400" />
          <span>{isIOS ? 'Install iOS' : 'Add to Phone'}</span>
        </button>

        {showGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#0C0E12] p-6">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-50">
                  {isIOS ? 'Install on iPhone / iPad' : 'Install on Android (S24 FE)'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100"
                  aria-label="Close install instructions"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {isIOS ? (
                <ol className="mt-3 space-y-2 text-sm text-slate-300 list-decimal list-inside">
                  <li>Tap the Share button in Safari.</li>
                  <li>Scroll down and tap Add to Home Screen.</li>
                  <li>Open SlateTap from your Home Screen.</li>
                </ol>
              ) : (
                <ol className="mt-3 space-y-2 text-sm text-slate-300 list-decimal list-inside">
                  <li>Open this page in Chrome on your phone.</li>
                  <li>Tap the three-dot menu in the top-right corner.</li>
                  <li>Tap Add to Home screen → Install app.</li>
                </ol>
              )}
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-xl bg-white/10 text-sm font-medium text-slate-100 hover:bg-white/15 transition"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
