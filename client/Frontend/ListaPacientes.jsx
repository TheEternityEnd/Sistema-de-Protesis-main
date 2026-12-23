import React, { useState, useEffect } from 'react';
import { Search, Users, ChevronRight, Phone, MapPin,
         Calendar, ChevronDown, ArrowUpDown } from 'lucide-react';
import axios from 'axios';
import { useTranslation } from 'react-i18next';
import { formatLocalizedDate, translateGender, translateProsthesisType } from '../src/utils/i18nHelpers';

const STATUS_STYLE = {
  'Entregado':          'bg-emerald-50 text-emerald-700 border-emerald-200',
  'En proceso':         'bg-blue-50   text-blue-700   border-blue-200',
  'En Fabricacion':     'bg-indigo-50 text-indigo-700 border-indigo-200',
  'En Ajuste':          'bg-amber-50  text-amber-700  border-amber-200',
  'Listo para Entrega': 'bg-teal-50   text-teal-700   border-teal-200',
};

const StatusBadge = ({ estado, t }) => {
  const cls   = STATUS_STYLE[estado] || STATUS_STYLE['En proceso'];
  const key   = (estado || 'en proceso').toLowerCase();
  const label = t(`data.status.${key}`, { defaultValue: estado || 'En proceso' });
  return (
    <span className={`inline-flex items-center border text-[11px] px-2.5 py-0.5 rounded-md font-semibold whitespace-nowrap ${cls}`}>
      {label}
    </span>
  );
};

const FilterSelect = ({ value, onChange, children }) => (
  <div className="relative">
    <ChevronDown size={12} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
    <select
      value={value}
      onChange={e => onChange(e.target.value)}
      className="pl-3 pr-7 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg
                 focus:outline-none transition appearance-none cursor-pointer font-medium text-slate-600"
      onFocus={e  => { e.target.style.borderColor = 'var(--c-primary-lt)'; }}
      onBlur={e   => { e.target.style.borderColor = ''; }}
    >
      {children}
    </select>
  </div>
);

const ListaPacientes = ({ onNavigate, refreshKey }) => {
  const { t } = useTranslation();
  const [pacientes, setPacientes] = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [search,      setSearch]      = useState('');
  const [filterTipo,  setFilterTipo]  = useState('all');
  const [filterEstado,setFilterEstado]= useState('all');
  const [sortBy,      setSortBy]      = useState('fecha_desc');

  useEffect(() => {
    axios.get(`http://${window.location.hostname}:5000/api/pacientes`)
      .then(r => setPacientes(r.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [refreshKey]);

  const filtered = pacientes
    .filter(p => {
      const q = search.trim().toLowerCase();
      const idStr = `PX-${String(p.id || 0).padStart(4, '0')}`.toLowerCase();
      const matchSearch = !q ||
        p.nombre_completo?.toLowerCase().includes(q) ||
        idStr.includes(q) ||
        String(p.id).includes(q);
      const matchTipo   = filterTipo   === 'all' || p.tipo_protesis === filterTipo;
      const isEntregado = p.estado === 'Entregado';
      const matchEstado =
        filterEstado === 'all'            ? true :
        filterEstado === 'entregado'      ? isEntregado :
        filterEstado === 'proceso'        ? p.estado === 'En proceso' :
        filterEstado === 'en_fabricacion' ? p.estado === 'En Fabricacion' :
        true;
      return matchSearch && matchTipo && matchEstado;
    })
    .sort((a, b) => {
      switch (sortBy) {
        case 'nombre_az':  return (a.nombre_completo || '').localeCompare(b.nombre_completo || '');
        case 'nombre_za':  return (b.nombre_completo || '').localeCompare(a.nombre_completo || '');
        case 'fecha_asc':  return new Date(a.fecha_registro) - new Date(b.fecha_registro);
        case 'fecha_desc': return new Date(b.fecha_registro) - new Date(a.fecha_registro);
        default:           return 0;
      }
    });

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-6xl mx-auto px-6 py-8">

        {/* Encabezado */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-slate-800">{t('list_patients.page_title')}</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {pacientes.length === 1
              ? t('list_patients.registered_count', { count: 1 })
              : t('list_patients.registered_count_plural', { count: pacientes.length })}
          </p>
        </div>

        {/* ── Barra de búsqueda + filtros ─────────────────────────────────── */}
        <div className="bg-white border border-slate-200 rounded-xl p-3 mb-5 shadow-sm
                        flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">

          {/* Búsqueda */}
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder={t('list_patients.search_by_id_placeholder')}
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200
                         rounded-lg focus:outline-none transition"
              onFocus={e => { e.target.style.borderColor = 'var(--c-primary-lt)'; e.target.style.boxShadow = '0 0 0 3px rgba(61,143,160,0.1)'; }}
              onBlur={e  => { e.target.style.borderColor = ''; e.target.style.boxShadow = ''; }}
            />
          </div>

          {/* Divisor */}
          <div className="hidden sm:block h-8 w-px bg-slate-200" />

          {/* Tipo de prótesis */}
          <FilterSelect value={filterTipo} onChange={setFilterTipo}>
            <option value="all">{t('list_patients.filter_all_types')}</option>
            <option value="Externa">{t('data.type.externa')}</option>
            <option value="Interna">{t('data.type.interna')}</option>
          </FilterSelect>

          {/* Estado */}
          <FilterSelect value={filterEstado} onChange={setFilterEstado}>
            <option value="all">{t('list_patients.filter_all_status')}</option>
            <option value="proceso">{t('list_patients.filter_in_process_unapproved')}</option>
            <option value="en_fabricacion">{t('data.status.en fabricacion')}</option>
            <option value="entregado">{t('list_patients.filter_delivered')}</option>
          </FilterSelect>

          {/* Ordenar */}
          <div className="flex items-center gap-1.5">
            <ArrowUpDown size={13} className="text-slate-400 flex-shrink-0" />
            <FilterSelect value={sortBy} onChange={setSortBy}>
              <option value="fecha_desc">{t('list_patients.sort_newest')}</option>
              <option value="fecha_asc">{t('list_patients.sort_oldest')}</option>
              <option value="nombre_az">{t('list_patients.sort_name_az')}</option>
              <option value="nombre_za">{t('list_patients.sort_name_za')}</option>
            </FilterSelect>
          </div>
        </div>

        {/* ── Tabla ─────────────────────────────────────────────────────────── */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          {/* Cabecera */}
          <div className="grid grid-cols-12 gap-2 px-5 py-3 bg-slate-50 border-b border-slate-200
                          text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
            <div className="col-span-4">{t('list_patients.col_patient')}</div>
            <div className="col-span-2 hidden md:block">{t('list_patients.col_contact')}</div>
            <div className="col-span-2 hidden lg:block">{t('list_patients.col_prosthesis')}</div>
            <div className="col-span-2">{t('list_patients.col_status')}</div>
            <div className="col-span-1 hidden sm:block">{t('list_patients.col_date')}</div>
            <div className="col-span-1"></div>
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-slate-400 animate-pulse">{t('dashboard.loading')}</div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center">
              <Users size={32} className="mx-auto text-slate-300 mb-3" />
              <p className="text-slate-500 font-medium text-sm">
                {pacientes.length === 0 ? t('dashboard.no_patients') : t('list_patients.no_results_search')}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filtered.map(p => (
                <div
                  key={p.id}
                  onClick={() => onNavigate('detalle-paciente', p)}
                  className="grid grid-cols-12 gap-2 px-5 py-3.5 items-center
                             hover:bg-slate-50 cursor-pointer transition group"
                >
                  {/* Avatar + Nombre */}
                  <div className="col-span-4 flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-full flex items-center justify-center
                                    text-xs font-bold flex-shrink-0"
                         style={{ backgroundColor: '#E8F4F8', color: 'var(--c-primary)' }}>
                      {(p.nombre_completo || '?').charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-800 truncate
                                    group-hover:text-[var(--c-primary)] transition">
                        {p.nombre_completo}
                      </p>
                      <p className="text-xs text-slate-400 truncate">
                        {t('list_patients.patient_meta', {
                          id: `PX-${String(p.id).padStart(4,'0')}`,
                          age: p.edad,
                          gender: translateGender(p.genero),
                        })}
                      </p>
                    </div>
                  </div>

                  {/* Contacto */}
                  <div className="col-span-2 hidden md:block min-w-0">
                    {p.telefono && (
                      <p className="text-xs text-slate-600 flex items-center gap-1 truncate">
                        <Phone size={11} className="text-slate-400 flex-shrink-0" />{p.telefono}
                      </p>
                    )}
                    {p.municipio && (
                      <p className="text-xs text-slate-400 flex items-center gap-1 truncate">
                        <MapPin size={11} className="flex-shrink-0" />{p.municipio}
                      </p>
                    )}
                    {!p.telefono && !p.municipio && <span className="text-xs text-slate-300">—</span>}
                  </div>

                  {/* Prótesis */}
                  <div className="col-span-2 hidden lg:block min-w-0">
                    {p.tipo_protesis ? (
                      <>
                        <p className="text-xs font-medium text-slate-700 truncate">{translateProsthesisType(p.tipo_protesis)}</p>
                        {p.subtipo_protesis && (
                          <p className="text-xs text-slate-400 truncate">{p.subtipo_protesis}</p>
                        )}
                      </>
                    ) : <span className="text-xs text-slate-300">—</span>}
                  </div>

                  {/* Estado */}
                  <div className="col-span-2">
                    <StatusBadge estado={p.estado} t={t} />
                  </div>

                  {/* Fecha */}
                  <div className="col-span-1 hidden sm:block">
                    <p className="text-xs text-slate-400 flex items-center gap-1">
                      <Calendar size={11} className="flex-shrink-0" />
                      {formatLocalizedDate(p.fecha_registro, { day: '2-digit', month: 'short' })}
                    </p>
                  </div>

                  {/* Flecha */}
                  <div className="col-span-1 flex justify-end">
                    <ChevronRight size={15} className="text-slate-300 group-hover:text-[var(--c-primary)] transition" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Footer */}
          {filtered.length > 0 && (
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 text-xs text-slate-400">
              <span
                dangerouslySetInnerHTML={{
                  __html: t('list_patients.showing_count', { shown: filtered.length, total: pacientes.length }),
                }}
              />
            </div>
          )}
        </div>

      </div>
    </div>
  );
};

export default ListaPacientes;
