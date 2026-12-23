import React from 'react';
import { useTranslation } from 'react-i18next';
import { X, Settings, Bot, Globe, RefreshCw } from 'lucide-react';

const SettingsModal = ({
  isOpen,
  onClose,
  isChatEnabled,
  onToggleChat,
  autoRefresh,
  onToggleAutoRefresh,
}) => {
  const { t, i18n } = useTranslation();

  if (!isOpen) return null;

  const currentLang = i18n.language.startsWith('es') ? 'es' : 'en';

  const handleLangChange = (lang) => {
    i18n.changeLanguage(lang);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{
        backdropFilter: 'blur(6px) brightness(0.85)',
        backgroundColor: 'rgba(15,23,42,0.35)',
        animation: 'fadeIn 0.2s ease',
      }}
      onClick={onClose}
    >
      <div
        className="relative bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col"
        style={{
          width: 'min(92vw, 400px)',
          animation: 'modalIn 0.22s cubic-bezier(0.34,1.56,0.64,1)',
          border: '1px solid var(--c-border)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="p-4 text-white relative overflow-hidden flex items-center gap-3 shrink-0"
          style={{
            backgroundImage: 'linear-gradient(135deg, var(--c-primary) 0%, var(--c-primary-lt) 60%, var(--c-accent) 100%)',
          }}
        >
          {/* Decorative Halo */}
          <div className="absolute top-0 right-0 w-24 h-24 bg-white/10 rounded-full blur-xl -translate-y-1/2 translate-x-1/3 pointer-events-none" />

          <div className="w-9 h-9 bg-white/20 backdrop-blur-md rounded-lg flex items-center justify-center border border-white/20 shadow-inner">
            <Settings size={18} className="text-white drop-shadow-sm" />
          </div>

          <div>
            <h3 className="text-base font-black tracking-tight">{t('settings.title')}</h3>
          </div>

          <button
            onClick={onClose}
            className="absolute top-4 right-4 text-white/70 hover:text-white hover:bg-white/10 w-7 h-7 rounded-lg flex items-center justify-center transition-all"
          >
            <X size={15} />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-4 overflow-y-auto max-h-[60vh] bg-slate-50">
          {/* Section: Language */}
          <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm space-y-3">
            <div className="flex items-center gap-2 pb-1.5 border-b border-slate-100">
              <Globe size={15} className="text-slate-400" style={{ color: 'var(--c-primary-lt)' }} />
              <h4 className="font-bold text-slate-700 text-xs uppercase tracking-wider">
                {t('settings.section_language')}
              </h4>
            </div>

            <div className="space-y-1.5">
              <div className="grid grid-cols-2 gap-2 mt-0.5">
                <button
                  onClick={() => handleLangChange('es')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold border transition-all flex items-center justify-center gap-1.5 ${
                    currentLang === 'es'
                      ? 'border-transparent text-white shadow-sm font-extrabold'
                      : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                  }`}
                  style={currentLang === 'es' ? { backgroundColor: 'var(--c-primary)' } : {}}
                >
                  Español
                </button>
                <button
                  onClick={() => handleLangChange('en')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold border transition-all flex items-center justify-center gap-1.5 ${
                    currentLang === 'en'
                      ? 'border-transparent text-white shadow-sm font-extrabold'
                      : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                  }`}
                  style={currentLang === 'en' ? { backgroundColor: 'var(--c-primary)' } : {}}
                >
                  English
                </button>
              </div>
            </div>
          </div>

          {/* Section: AI Assistant */}
          <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm space-y-3">
            <div className="flex items-center gap-2 pb-1.5 border-b border-slate-100">
              <Bot size={15} className="text-slate-400" style={{ color: 'var(--c-accent)' }} />
              <h4 className="font-bold text-slate-700 text-xs uppercase tracking-wider">
                {t('settings.section_assistant')}
              </h4>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="space-y-0.5 min-w-0 flex-1">
                <span className="text-xs font-bold text-slate-700 block">
                  {t('settings.assistant_enable')}
                </span>
                <p className="text-[10px] font-semibold text-slate-400 leading-normal">
                  {t('settings.assistant_desc')}
                </p>
              </div>

              {/* Sleek Small Toggle Switch */}
              <button
                onClick={onToggleChat}
                className={`w-9 h-5 rounded-full transition-colors relative flex items-center shrink-0 focus:outline-none ${
                  isChatEnabled ? 'bg-emerald-400' : 'bg-slate-200'
                }`}
              >
                <div
                  className={`w-4 h-4 rounded-full bg-white transition-transform shadow-md absolute ${
                    isChatEnabled ? 'translate-x-4.5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Section: Dashboard */}
          <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm space-y-3">
            <div className="flex items-center gap-2 pb-1.5 border-b border-slate-100">
              <RefreshCw size={15} className="text-slate-400" style={{ color: 'var(--c-primary)' }} />
              <h4 className="font-bold text-slate-700 text-xs uppercase tracking-wider">
                {t('settings.section_dashboard')}
              </h4>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="space-y-0.5 min-w-0 flex-1">
                <span className="text-xs font-bold text-slate-700 block">
                  {t('settings.auto_refresh')}
                </span>
                <p className="text-[10px] font-semibold text-slate-400 leading-normal">
                  {t('settings.auto_refresh_desc')}
                </p>
              </div>

              {/* Sleek Small Toggle Switch */}
              <button
                onClick={onToggleAutoRefresh}
                className={`w-9 h-5 rounded-full transition-colors relative flex items-center shrink-0 focus:outline-none ${
                  autoRefresh ? 'bg-emerald-400' : 'bg-slate-200'
                }`}
              >
                <div
                  className={`w-4 h-4 rounded-full bg-white transition-transform shadow-md absolute ${
                    autoRefresh ? 'translate-x-4.5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-3 bg-white border-t border-slate-100 flex items-center justify-end shrink-0">
          <button
            onClick={onClose}
            className="py-2 px-5 text-xs font-bold text-white rounded-lg shadow-md hover:scale-[1.01] active:scale-[0.99] transition-all"
            style={{
              backgroundImage: 'linear-gradient(135deg, var(--c-primary) 0%, var(--c-accent) 100%)',
            }}
          >
            {t('settings.save_close')}
          </button>
        </div>
      </div>

      <style>{`
        @keyframes modalIn {
          from { opacity: 0; transform: scale(0.95) translateY(12px); }
          to   { opacity: 1; transform: scale(1)    translateY(0);    }
        }
        @keyframes fadeIn {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
      `}</style>
    </div>
  );
};

export default SettingsModal;
