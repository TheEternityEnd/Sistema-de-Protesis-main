import React, { useState, useEffect, useCallback } from 'react';
import {
  Users, CheckCircle, Calendar, Clock,
  Plus, ChevronRight, RefreshCw, Activity, Bell
} from 'lucide-react';
import axios from 'axios';
import { useTranslation } from 'react-i18next';
import { formatLocalizedDate, translateGender, translateProsthesisType } from '../src/utils/i18nHelpers';

/* ── Utilidades ─────────────────────────────────────────────────── */
const fmtDate = (d) => {
  return formatLocalizedDate(d, { day: '2-digit', month: 'short', year: 'numeric' });
};

const STATUS_STYLE = {
  'Entregado':          'bg-emerald-50 text-emerald-700 border-emerald-200',
  'En proceso':         'bg-blue-50   text-blue-700   border-blue-200',
  'En Fabricacion':     'bg-indigo-50 text-indigo-700 border-indigo-200',
  'En Ajuste':          'bg-amber-50  text-amber-700  border-amber-200',
  'Listo para Entrega': 'bg-teal-50   text-teal-700   border-teal-200',
};

const StatusBadge = ({ estado, t }) => {
  const cls = STATUS_STYLE[estado] || STATUS_STYLE['En proceso'];
  const key = (estado || 'en proceso').toLowerCase();
  const label = t(`data.status.${key}`, { defaultValue: estado || 'En proceso' });
  return (
    <span className={`inline-flex items-center border text-[11px] px-2.5 py-0.5 rounded-md font-semibold ${cls}`}>
      {label}
    </span>
  );
};

/* ── Tarjeta de métrica ─────────────────────────────────────────── */
const MetricCard = ({ icon, label, value, color = 'var(--c-primary-lt)', bg = '#E8F4F8' }) => {
  const Icon = icon;
  return (
    <div className="bg-white border rounded-xl p-5 flex items-center gap-4" style={{ borderColor: 'var(--c-border)' }}>
      <div className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0"
           style={{ backgroundColor: bg }}>
        <Icon size={18} style={{ color }} />
      </div>
      <div>
        <p className="text-2xl font-bold text-slate-800 leading-none">{value ?? '—'}</p>
        <p className="text-xs text-slate-500 font-medium mt-1">{label}</p>
      </div>
    </div>
  );
};

/* ── Componente principal ───────────────────────────────────────── */
const Dashboard = ({ onNavigate, refreshKey }) => {
  const { t } = useTranslation();
  const [pacientes, setPacientes]   = useState([]);
  const [stats, setStats]           = useState(null);
  const [loading, setLoading]       = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdate, setLastUpdate] = useState(null);

  const computeStats = (lista) => {
    const hoy       = new Date();
    const mesInicio = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
    return {
      total:             lista.length,
      en_proceso:        lista.filter(p => p.estado !== 'Entregado').length,
      entregados:        lista.filter(p => p.estado === 'Entregado').length,
      este_mes:          lista.filter(p => new Date(p.fecha_registro) >= mesInicio).length,
      protesis_externas: lista.filter(p => p.tipo_protesis === 'Externa').length,
      protesis_internas: lista.filter(p => p.tipo_protesis === 'Interna').length,
      dias_promedio:     null,
    };
  };

  const fetchData = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const res   = await axios.get('/api/protesis/pacientes');
      const lista = res.data;
      setPacientes(lista);
      setStats(computeStats(lista));
      setLastUpdate(new Date());
      try {
        const s = await axios.get('/api/protesis/pacientes/stats');
        if (s.data) setStats(prev => ({ ...prev, dias_promedio: s.data.dias_promedio }));
      } catch {
        /* estadísticas extendidas opcionales */
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData, refreshKey]);
  useEffect(() => {
    const id = setInterval(() => {
      const isAutoRefreshEnabled = localStorage.getItem('protesis_auto_refresh') !== 'false';
      if (isAutoRefreshEnabled) {
        fetchData();
      }
    }, 30000);
    return () => clearInterval(id);
  }, [fetchData]);

  const recientes = pacientes.slice(0, 3);

  const upcomingDeliveries = pacientes.filter(p => {
    if (p.estado === 'Entregado' || !p.fecha_entrega_comprometida) return false;
    const commitDate = new Date(p.fecha_entrega_comprometida);
    // Add timezone offset to compare local dates correctly
    commitDate.setMinutes(commitDate.getMinutes() + commitDate.getTimezoneOffset());
    const diffTime = commitDate - new Date();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays >= -30 && diffDays <= 7;
  }).sort((a, b) => new Date(a.fecha_entrega_comprometida) - new Date(b.fecha_entrega_comprometida));

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-6xl mx-auto px-6 py-8">

        {/* ── Encabezado ────────────────────────────────────────── */}
        <div className="flex items-start justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold text-slate-800">
              {t('dashboard.org_name')}
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">{t('dashboard.org_subtitle')}</p>
          </div>
          <div className="flex items-center gap-2">
            {lastUpdate && (
              <span className="text-xs text-slate-400 hidden sm:block">
                {t('dashboard.updated_prefix')}{' '}
                {lastUpdate.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
            <button
              onClick={() => fetchData(true)}
              disabled={refreshing}
              className="flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg
                       hover:bg-white/80 transition disabled:opacity-50"
            style={{ color: 'var(--c-text-md)', background: 'var(--c-surface)', border: '1px solid var(--c-border)' }}
            >
              <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
              {refreshing ? t('dashboard.refreshing') : t('dashboard.refresh')}
            </button>
            <button
              onClick={() => onNavigate('nueva-evaluacion')}
              className="flex items-center gap-1.5 text-sm font-semibold text-white px-4 py-2 rounded-lg
                       transition shadow-sm"
            style={{ backgroundColor: 'var(--c-accent)' }}
            onMouseEnter={e => e.currentTarget.style.backgroundColor='var(--c-accent-dk)'}
            onMouseLeave={e => e.currentTarget.style.backgroundColor='var(--c-accent)' }
            >
              <Plus size={15} />
              {t('dashboard.new_eval')}
            </button>
          </div>
        </div>

        {/* ── Alertas de Entregas Próximas (Máx. 2) ──────────────── */}
        {upcomingDeliveries.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm mb-6 transition-all">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
              <div className="flex items-center gap-2">
                <Bell size={15} className="text-slate-400" />
                <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">Alertas de Entrega</span>
              </div>
              <button
                onClick={() => onNavigate('notificaciones')}
                className="text-xs font-bold text-slate-400 hover:text-slate-600 transition flex items-center gap-1"
              >
                Ver todas ({upcomingDeliveries.length}) <ChevronRight size={12} />
              </button>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {upcomingDeliveries.slice(0, 2).map((p) => {
                const commitDate = new Date(p.fecha_entrega_comprometida);
                commitDate.setMinutes(commitDate.getMinutes() + commitDate.getTimezoneOffset());
                const isOverdue = commitDate < new Date(new Date().setHours(0,0,0,0));
                const diffDays  = Math.ceil((commitDate - new Date()) / (1000 * 60 * 60 * 24));
                
                const statusColor = isOverdue ? 'text-red-600' : diffDays <= 3 ? 'text-orange-500' : 'text-blue-600';
                const dotClass    = isOverdue ? 'bg-red-500'  : diffDays <= 3 ? 'bg-orange-400'  : 'bg-blue-400';
                const labelText   = isOverdue
                  ? `Atrasada ${Math.abs(diffDays)}d`
                  : diffDays === 0
                  ? 'Entrega Hoy'
                  : `En ${diffDays} días`;

                return (
                  <div
                    key={p.id}
                    onClick={() => onNavigate('detalle-paciente', p)}
                    className="flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 transition-all cursor-pointer border border-slate-100 group"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${dotClass} animate-pulse`} />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-800 truncate group-hover:text-[var(--c-primary)] transition-colors">
                          {p.nombre_completo}
                        </p>
                        <p className="text-[10px] text-slate-400 font-semibold truncate">
                          {translateProsthesisType(p.tipo_protesis, t)}{p.subtipo_protesis ? ` • ${p.subtipo_protesis}` : ''}
                        </p>
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={`text-xs font-black uppercase tracking-wider ${statusColor}`}>
                        {labelText}
                      </span>
                      <ChevronRight size={13} className="text-slate-300 group-hover:text-slate-500 transition-colors" />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── Métricas ──────────────────────────────────────────── */}
        {loading ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="bg-white border border-slate-200 rounded-xl h-20 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <MetricCard icon={Users}       label={t('dashboard.stats.total')}         value={stats?.total}      color="var(--c-primary)"    bg="#E8F4F8" />
            <MetricCard icon={Activity}    label={t('dashboard.stats.active_cases')}  value={stats?.en_proceso} color="#0284c7" bg="#e0f2fe" />
            <MetricCard icon={CheckCircle} label={t('dashboard.stats.delivered')}     value={stats?.entregados}  color="var(--c-success)"   bg="#E6F7F3" />
            <MetricCard icon={Calendar}    label={t('dashboard.stats.this_month')}    value={stats?.este_mes}    color="#4155B5"             bg="#EEF2FF" />
          </div>
        )}

        {/* ── Fila: tiempo promedio + distribución ──────────────── */}
        {!loading && stats && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500 font-medium uppercase tracking-wide mb-1 flex items-center gap-1.5">
                <Clock size={12} style={{ color: 'var(--c-primary-lt)' }} /> {t('dashboard.stats.avg_days')}
              </p>
              <p className="text-3xl font-bold text-slate-800">
                {stats.dias_promedio ?? '—'}
                <span className="text-sm font-normal text-slate-500 ml-1">{t('common.days')}</span>
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 md:col-span-2">
              <p className="text-xs text-slate-500 font-medium uppercase tracking-wide mb-3">
                {t('dashboard.stats.distribution')}
              </p>
              <div className="space-y-2.5">
                {[
                  { label: t('dashboard.stats.external'), val: stats.protesis_externas, color: 'bg-[#2B7A8C]'  },
                  { label: t('dashboard.stats.internal'), val: stats.protesis_internas, color: 'bg-[#E8C148]'  },
                ].map(({ label, val, color }) => {
                  const pct = stats.total > 0 ? Math.round((val / stats.total) * 100) : 0;
                  return (
                    <div key={label}>
                      <div className="flex justify-between text-sm font-medium text-slate-700 mb-1">
                        <span>{label}</span>
                        <span className="text-slate-400">{val} ({pct}%)</span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div className={`h-full ${color} rounded-full`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ── Pacientes recientes ────────────────────────────────── */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {/* Cabecera tabla */}
          <div className="flex items-center justify-between px-5 py-4 border-b"
               style={{ borderColor: 'var(--c-border)' }}>
            <h2 className="font-semibold flex items-center gap-2 text-sm"
                style={{ color: 'var(--c-text)' }}>
              <Users size={15} style={{ color: 'var(--c-primary-lt)' }} />
              {t('dashboard.recent_patients')}
              <span className="text-xs text-slate-400 font-normal bg-slate-100 px-2 py-0.5 rounded-md">
                {t('dashboard.recent_count', { count: recientes.length })}
              </span>
            </h2>
            {pacientes.length > 3 && (
              <button
                onClick={() => onNavigate('pacientes')}
                className="text-sm font-medium flex items-center gap-1 hover:underline"
                style={{ color: 'var(--c-accent)' }}
              >
                {t('dashboard.view_all_short')} <ChevronRight size={14} />
              </button>
            )}
          </div>

          {/* Filas */}
          {loading ? (
            <div className="p-6 text-center text-slate-400 text-sm animate-pulse">{t('common.loading')}</div>
          ) : recientes.length === 0 ? (
            <div className="p-10 text-center text-slate-400 text-sm">
              {t('dashboard.no_patients')}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recientes.map((p) => (
                <div
                  key={p.id}
                  onClick={() => onNavigate('detalle-paciente', p)}
                  className="flex items-center justify-between px-5 py-3.5 hover:bg-slate-50
                             cursor-pointer transition group"
                >
                  {/* Avatar + info */}
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full flex items-center
                                    justify-center text-sm font-bold flex-shrink-0"
                         style={{ backgroundColor: '#E8F4F8', color: 'var(--c-primary)', border: '1px solid #C5DFE8' }}>
                      {(p.nombre_completo || '?').charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-800 text-sm truncate">{p.nombre_completo}</p>
                      <p className="text-xs text-slate-400 truncate">
                        {p.edad} {t('details.years')} · {translateGender(p.genero)}
                        {p.municipio ? ` · ${p.municipio}` : ''}
                      </p>
                    </div>
                  </div>

                  {/* Badges + fecha */}
                  <div className="flex items-center gap-3 flex-shrink-0 ml-4">
                    <StatusBadge estado={p.estado} t={t} />
                    {p.tipo_protesis && (
                      <span className="hidden md:inline text-xs text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md font-medium">
                        {translateProsthesisType(p.tipo_protesis)}
                      </span>
                    )}
                    <span className="hidden sm:inline text-xs text-slate-400">{fmtDate(p.fecha_registro)}</span>
                    <ChevronRight size={14} style={{ color: 'var(--c-border)' }}
                                  className="group-hover:text-[var(--c-accent)] transition" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

      </div>
    </div>
  );
};

export default Dashboard;