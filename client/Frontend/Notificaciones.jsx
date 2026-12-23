import React, { useState, useEffect } from 'react';
import { AlertCircle, Clock, Calendar, ChevronRight, Loader2, Wrench } from 'lucide-react';
import axios from 'axios';
import { useTranslation } from 'react-i18next';

/** Parsea fecha comprometida a medianoche local; null si no es válida */
const parseCommitDate = (raw) => {
  if (raw == null || raw === '') return null;
  try {
    const isDateOnly =
      typeof raw === 'string' &&
      (raw.endsWith('T00:00:00.000Z') || !raw.includes('T'));
    const safeStr = isDateOnly ? raw.split('T')[0] + 'T12:00:00' : raw;
    const d = new Date(safeStr);
    if (Number.isNaN(d.getTime())) return null;
    const local = new Date(d);
    local.setMinutes(local.getMinutes() + local.getTimezoneOffset());
    local.setHours(0, 0, 0, 0);
    return local;
  } catch {
    return null;
  }
};

const formatLocaleDate = (raw, locale) => {
  const d = parseCommitDate(raw);
  if (!d) return '—';
  try {
    return d.toLocaleDateString(locale, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
};

const Notificaciones = ({ onNavigate, refreshKey }) => {
  const { t, i18n } = useTranslation();
  const dateLocale = i18n.language?.startsWith('en') ? 'en-US' : 'es-MX';
  const [deliveries, setDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(false);

  useEffect(() => {
    const fetchNotificaciones = async () => {
      setLoading(true);
      setFetchError(false);
      try {
        const res = await axios.get(
          `http://${window.location.hostname}:5000/api/pacientes`
        );
        const lista = Array.isArray(res.data) ? res.data : [];

        const filtered = lista
          .filter(
            (p) =>
              p.estado === 'En Fabricacion' && p.fecha_entrega_comprometida
          )
          .sort((a, b) => {
            const da = parseCommitDate(a.fecha_entrega_comprometida);
            const db = parseCommitDate(b.fecha_entrega_comprometida);
            if (!da && !db) return 0;
            if (!da) return 1;
            if (!db) return -1;
            return da - db;
          });

        setDeliveries(filtered);
      } catch (err) {
        console.error('Error fetching notificaciones:', err);
        setFetchError(true);
        setDeliveries([]);
      } finally {
        setLoading(false);
      }
    };

    fetchNotificaciones();
  }, [refreshKey]);

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-4xl mx-auto px-6 py-8">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <Wrench className="text-slate-600" /> {t('notifications.title')}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {t('notifications.subtitle')}
          </p>
        </div>

        {fetchError ? (
          <div className="bg-white rounded-2xl border border-red-200 p-8 text-center shadow-sm">
            <p className="text-red-600 font-medium">
              {t('notifications.load_error', 'No se pudieron cargar las notificaciones. Verifique que el servidor esté activo.')}
            </p>
          </div>
        ) : deliveries.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-sm">
            <div className="w-16 h-16 bg-emerald-50 rounded-full flex items-center justify-center mx-auto mb-4">
              <AlertCircle size={32} className="text-emerald-500" />
            </div>
            <h3 className="text-lg font-bold text-slate-800">
              {t('notifications.all_clear')}
            </h3>
            <p className="text-slate-500 mt-2">{t('notifications.no_pending')}</p>
          </div>
        ) : (
          <div className="space-y-4">
            {deliveries.map((p) => {
              const commitDate = parseCommitDate(p.fecha_entrega_comprometida);
              const today = new Date();
              today.setHours(0, 0, 0, 0);

              const isOverdue = commitDate ? commitDate < today : false;
              const diffDays = commitDate
                ? Math.ceil((commitDate - today) / (1000 * 60 * 60 * 24))
                : null;

              const isToday = diffDays === 0;
              const isUrgent = diffDays != null && diffDays > 0 && diffDays <= 3;

              let cardStyle = 'bg-blue-50 border-blue-200';
              let textStyle = 'text-blue-800';
              let tagText = t('notifications.next_delivery');

              if (isOverdue) {
                cardStyle = 'bg-red-50 border-red-200';
                textStyle = 'text-red-800';
                tagText = t('notifications.overdue');
              } else if (isToday) {
                cardStyle = 'bg-orange-50 border-orange-200';
                textStyle = 'text-orange-800';
                tagText = t('notifications.delivery_today');
              } else if (isUrgent) {
                cardStyle = 'bg-amber-50 border-amber-200';
                textStyle = 'text-amber-800';
                tagText = t('notifications.urgent');
              }

              return (
                <div
                  key={p.id}
                  className={`flex items-start md:items-center justify-between gap-4 p-5 rounded-2xl border shadow-sm transition-all hover:shadow-md ${cardStyle} ${textStyle}`}
                >
                  <div className="flex items-start gap-4">
                    <div className="mt-1 bg-white/50 p-2 rounded-xl backdrop-blur-sm">
                      {isOverdue ? <AlertCircle size={24} /> : <Clock size={24} />}
                    </div>
                    <div>
                      <div className="flex items-center gap-3 mb-1">
                        <h4 className="font-bold text-lg">{p.nombre_completo}</h4>
                        <span className="px-2 py-0.5 bg-white/60 rounded-full text-[10px] font-bold uppercase tracking-widest border border-white/40">
                          {tagText}
                        </span>
                      </div>
                      <p className="text-sm opacity-90 flex items-center gap-1.5 flex-wrap">
                        <Calendar size={14} />
                        {t('notifications.committed_date')}{' '}
                        {formatLocaleDate(p.fecha_entrega_comprometida, dateLocale)}
                        {isOverdue && diffDays != null && (
                          <span className="font-bold ml-1">
                            ({t('notifications.overdue_days')}{' '}
                            {Math.abs(diffDays)} {t('notifications.days')})
                          </span>
                        )}
                        {isToday && (
                          <span className="font-bold ml-1">
                            ({t('notifications.today')})
                          </span>
                        )}
                        {diffDays != null && diffDays > 0 && !isToday && (
                          <span className="font-medium ml-1">
                            ({t('notifications.days_left')} {diffDays}{' '}
                            {t('notifications.days')})
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('detalle-paciente', p)}
                    className="flex-shrink-0 flex items-center justify-center gap-1 bg-white/50 hover:bg-white text-sm font-bold px-4 py-2.5 rounded-xl border border-white/60 transition-all"
                  >
                    {t('notifications.view_details')}{' '}
                    <ChevronRight size={16} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default Notificaciones;
