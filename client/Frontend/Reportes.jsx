import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { useTranslation } from 'react-i18next';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from 'recharts';
import * as XLSX from 'xlsx';
import {
  BarChart2, Download, RefreshCw, Users, CheckCircle,
  Clock, Activity,
} from 'lucide-react';
import Swal from 'sweetalert2';
import {translateProsthesisType, translateStatus, translateProsthesisSubtype} from '../src/utils/i18nHelpers';

/* ── Paleta corporativa ───────────────────────────────────────────────────── */
const C = {
  primary  : '#2B7A8C',
  accent   : '#4AADA0',
  light    : '#3D8FA0',
  bg       : '#F4F6F9',
  border   : '#DDE3EA',
  text     : '#1F2D3D',
  textMd   : '#4A6077',
  CHART    : ['#2B7A8C', '#4AADA0', '#3D8FA0', '#5BC4B8', '#7DD4CD',
              '#A0E2DC', '#1A5C6A', '#236B7A'],
};

/* ── Tooltip personalizado ───────────────────────────────────────────────── */
const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white rounded-xl shadow-lg px-4 py-3"
         style={{ border: `1px solid ${C.border}` }}>
      <p className="text-xs font-bold mb-1" style={{ color: C.textMd }}>{label}</p>
      {payload.map((p, i) => (
        <p key={i} className="text-sm font-semibold" style={{ color: p.color }}>
          {p.name}: <span style={{ color: C.text }}>{p.value}</span>
        </p>
      ))}
    </div>
  );
};

/* ── Tarjeta de stat ─────────────────────────────────────────────────────── */
const StatCard = ({ icon, label, value, sub, color }) => {
  const Icon = icon;
  return (
    <div className="bg-white rounded-2xl p-5 flex items-center gap-4"
         style={{ border: `1px solid ${C.border}` }}>
      <div className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0"
           style={{ backgroundColor: `${color}18`, color }}>
        <Icon size={22} />
      </div>
      <div>
        <p className="text-2xl font-black" style={{ color: C.text }}>{value ?? '—'}</p>
        <p className="text-xs font-semibold" style={{ color: C.textMd }}>{label}</p>
        {sub && <p className="text-[11px] mt-0.5" style={{ color: C.light }}>{sub}</p>}
      </div>
    </div>
  );
};

/* ── Tarjeta de gráfica ──────────────────────────────────────────────────── */
const ChartCard = ({ title, children }) => (
  <div className="bg-white rounded-2xl p-5" style={{ border: `1px solid ${C.border}` }}>
    <h3 className="text-sm font-bold mb-4" style={{ color: C.text }}>{title}</h3>
    {children}
  </div>
);

/* ══════════════════════════════════════════════════════════════════════════ */
const Reportes = ({ refreshKey }) => {
  const { t, i18n } = useTranslation();
  const anioActual = new Date().getFullYear();
  const [anio,        setAnio]        = useState(anioActual);
  const [loading,     setLoading]     = useState(true);
  const [exporting,   setExporting]   = useState(false);
  const [mesExport,   setMesExport]   = useState('todos');

  const [resumen,     setResumen]     = useState(null);
  const [porMes,      setPorMes]      = useState([]);
  const [tipos,       setTipos]       = useState([]);
  const [subtipos,    setSubtipos]    = useState([]);
  const [estados,     setEstados]     = useState([]);

const monthNames = Array.from(
    { length: 12 },
    (_, indice) => t(`common.months.${indice + 1}`)
);

  /* ── Carga de datos ────────────────────────────────────────────────────── */
  const cargarDatos = useCallback(async () => {
    setLoading(true);
    try {
      const [rMes, rTipos, rEstados, rResumen] = await Promise.all([
    axios.get(`/api/protesis/reportes/pacientes-por-mes?anio=${anio}`),
    axios.get(`/api/protesis/reportes/tipos-protesis?anio=${anio}`),
    axios.get(`/api/protesis/reportes/tiempo-estados?anio=${anio}`),
    axios.get(`/api/protesis/reportes/resumen-anual?anio=${anio}`),
]);

      // Completar los 12 meses aunque no haya datos
      const shortMonths = t('reports.months.short', { returnObjects: true });
      const MESES = Array.isArray(shortMonths) ? shortMonths : ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
      const mesFilled = MESES.map((m, i) => {
        const found = rMes.data.find(r => parseInt(r.mes_num) === i + 1);
        return { mes: m, total: found ? parseInt(found.total) : 0 };
      });

      setPorMes(mesFilled);
      setTipos(rTipos.data.tipos.map(r => ({ name: translateProsthesisType(r.tipo), value: parseInt(r.total) })));
      setSubtipos(
    rTipos.data.subtipos.map(registro => ({
        subtipo: translateProsthesisSubtype(registro.subtipo),
        total: parseInt(registro.total, 10)
    }))
);
      setEstados(rEstados.data.map(r => ({
        estado: translateStatus(r.estado),
        total: parseInt(r.total),
        dias: parseFloat(r.dias_promedio) || 0,
      })));
      setResumen(rResumen.data);
    } catch (err) {
      console.error('Error cargando reportes:', err);
    } finally {
      setLoading(false);
    }
  }, [anio, t]);

  useEffect(() => { cargarDatos(); }, [cargarDatos, refreshKey]);

  /* ── Exportar Excel ────────────────────────────────────────────────────── */
  const exportarExcel = async () => {
    setExporting(true);
    try {
      const { data } = await axios.get(`/api/protesis/reportes/exportar?anio=${anio}`);

      // Filtrar pacientes del año seleccionado
      let filteredData = data.filter(p => {
        if (!p["Fecha Registro"]) return false;
        const regDate = new Date(p["Fecha Registro"]);
        return !isNaN(regDate.getTime()) && regDate.getFullYear() === anio;
      });

      // Filtrar por mes específico si aplica
      const isFilteredByMonth = mesExport !== 'todos';
      if (isFilteredByMonth) {
        const targetMonthIdx = parseInt(mesExport);
        filteredData = filteredData.filter(p => {
          const regDate = new Date(p["Fecha Registro"]);
          return regDate.getMonth() === targetMonthIdx;
        });
      }

      const wb = XLSX.utils.book_new();

      /* Hoja 1: Resumen */
      const resumenData = resumen ? [
        [t('reports.export.metric'), t('reports.export.value')],
        [t('reports.export.total_patients'),        isFilteredByMonth ? filteredData.length : resumen.total_pacientes],
        [t('reports.export.delivered'),             isFilteredByMonth ? filteredData.filter(p => p["Estado"] === 'Entregado').length : resumen.entregados],
        [t('reports.export.in_process'),            isFilteredByMonth ? filteredData.filter(p => p["Estado"] !== 'Entregado').length : resumen.en_proceso],
        [t('dashboard.stats.external'),             isFilteredByMonth ? filteredData.filter(p => p["Tipo Prótesis"] === 'Externa').length : resumen.externas],
        [t('dashboard.stats.internal'),             isFilteredByMonth ? filteredData.filter(p => p["Tipo Prótesis"] === 'Interna').length : resumen.internas],
        [t('reports.export.avg_days'),              isFilteredByMonth ? '—' : (resumen.dias_promedio_entrega ?? t('reports.export.no_data'))],
        [t('reports.export.registered_in', { year: anio }),    isFilteredByMonth ? filteredData.length : resumen.registrados_este_anio],
      ] : [[t('reports.export.no_data')]];
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(resumenData), t('reports.export.sheet_summary'));

      /* Hoja 2: Pacientes por mes (solo si exporta todo el año) */
      if (!isFilteredByMonth) {
        const mesData = [
          [t('reports.export.month'), t('reports.export.month_total')],
          ...porMes.map(r => [r.mes, r.total]),
        ];
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(mesData), `${t('sidebar.patients')} ${anio}`);
      }

      /* Hoja 3: Tipos de prótesis */
      const typesCount = {};
      const subtypesCount = {};
      
      filteredData.forEach(p => {
        const typeKey = p["Tipo Prótesis"] || t('common.not_specified', { defaultValue: 'Sin especificar' });
        typesCount[typeKey] = (typesCount[typeKey] || 0) + 1;
        
        const subKey = p["Subtipo"] || t('common.not_specified', { defaultValue: 'Sin especificar' });
        subtypesCount[subKey] = (subtypesCount[subKey] || 0) + 1;
      });

      const typesList = Object.keys(typesCount).map(name => [name, typesCount[name]]);
      const subtypesList = Object.keys(subtypesCount).map(name => [name, subtypesCount[name]]);

      const tiposData = [
        [t('reports.export.type'), t('reports.export.total')],
        ...typesList,
        [],
        [t('reports.export.subtype'), t('reports.export.total')],
        ...subtypesList,
      ];
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(tiposData), t('reports.export.sheet_types'));

      /* Hojas Mensuales o Pacientes Completos */
      if (isFilteredByMonth) {
        const selectedMonthName = monthNames[parseInt(mesExport)];
        const wsMonth = XLSX.utils.json_to_sheet(filteredData);
        XLSX.utils.book_append_sheet(wb, wsMonth, selectedMonthName);
      } else {
        const ws4 = XLSX.utils.json_to_sheet(filteredData);
        XLSX.utils.book_append_sheet(wb, ws4, t('reports.export.sheet_patients'));

        /* Hojas Adicionales: Pacientes por Meses individuales */
        const patientsByMonth = {};
        filteredData.forEach(p => {
          const regDate = new Date(p["Fecha Registro"]);
          const monthIndex = regDate.getMonth();
          const monthName = monthNames[monthIndex];
          if (!patientsByMonth[monthName]) {
            patientsByMonth[monthName] = [];
          }
          patientsByMonth[monthName].push(p);
        });

        monthNames.forEach(monthName => {
          if (patientsByMonth[monthName] && patientsByMonth[monthName].length > 0) {
            const wsMonth = XLSX.utils.json_to_sheet(patientsByMonth[monthName]);
            XLSX.utils.book_append_sheet(wb, wsMonth, monthName);
          }
        });
      }

      /* Descargar con enlace nativo */
      const selectedMonthStr = isFilteredByMonth ? `_${monthNames[parseInt(mesExport)]}` : '';
      const filename = `Reporte_Protesis${selectedMonthStr}_${anio}.xlsx`;

      const buf  = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([buf], { type: 'application/octet-stream' });
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href     = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      Swal.fire({
        icon: 'success',
        title: t('reports.export.success_title'),
        text: t('reports.export.success_text', { year: anio }),
        confirmButtonColor: '#3085d6',
        timer: 3000
      });
    } catch (err) {
      console.error('Error exportando:', err);
      Swal.fire({
        icon: 'error',
        title: t('common.error'),
        text: t('reports.export.error_text'),
        confirmButtonColor: '#d33'
      });
    } finally {
      setExporting(false);
    }
  };

  /* ── Años disponibles (desde 2026 de forma dinámica) ─────────────────── */
  const aniosDisp = [];
  const startYear = 2026;
  for (let y = startYear; y <= Math.max(startYear, anioActual); y++) {
    aniosDisp.push(y);
  }

  /* ══════════════════════════════════════════════════════════════════════ */
  return (
    <div className="min-h-screen font-sans pb-12" style={{ backgroundColor: C.bg }}>
      <div className="max-w-7xl mx-auto p-6">

        {/* ── Encabezado ─────────────────────────────────────────────────── */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center"
                 style={{ backgroundImage: `linear-gradient(135deg, ${C.primary}, ${C.accent})` }}>
              <BarChart2 size={20} className="text-white" />
            </div>
            <div>
              <h1 className="text-xl font-black" style={{ color: C.text }}>{t('reports.title')}</h1>
              <p className="text-xs" style={{ color: C.textMd }}>{t('reports.subtitle')}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Selector de Mes */}
            <select
              value={mesExport}
              onChange={e => setMesExport(e.target.value)}
              className="text-sm rounded-xl px-3 py-2 font-semibold outline-none transition"
              style={{ border: `1px solid ${C.border}`, color: C.text, backgroundColor: '#fff' }}
            >
              <option value="todos">{t('reports.export.all_months', 'Todos los meses')}</option>
              {monthNames.map((name, idx) => (
                <option key={idx} value={idx}>{name}</option>
              ))}
            </select>

            {/* Selector de año */}
            <select
              value={anio}
              onChange={e => setAnio(Number(e.target.value))}
              className="text-sm rounded-xl px-3 py-2 font-semibold outline-none transition"
              style={{ border: `1px solid ${C.border}`, color: C.text, backgroundColor: '#fff' }}
            >
              {aniosDisp.map(a => <option key={a} value={a}>{a}</option>)}
            </select>

            {/* Refrescar */}
            <button
              onClick={cargarDatos}
              disabled={loading}
              className="w-9 h-9 rounded-xl flex items-center justify-center transition"
              style={{ border: `1px solid ${C.border}`, backgroundColor: '#fff', color: C.textMd }}
              title={t('reports.refresh')}
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            </button>

            {/* Exportar Excel */}
            <button
              onClick={exportarExcel}
              disabled={exporting || loading}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white transition disabled:opacity-60"
              style={{ backgroundImage: `linear-gradient(135deg, ${C.primary}, ${C.accent})` }}
            >
              <Download size={15} />
              {exporting ? t('reports.exporting') : t('reports.export_excel')}
            </button>
          </div>
        </div>

        {/* ── Stats de resumen ────────────────────────────────────────────── */}
        {loading ? (
          <div className="flex items-center justify-center py-24">
            <RefreshCw size={28} className="animate-spin" style={{ color: C.primary }} />
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
              <StatCard icon={Users}       label={t('reports.stats.total')}         value={resumen?.total_pacientes}         color={C.primary} />
              <StatCard icon={CheckCircle} label={t('reports.stats.delivered')}              value={resumen?.entregados}              color="#2A8A6C" />
              <StatCard icon={Activity}    label={t('reports.stats.in_process')}              value={resumen?.en_proceso}              color="#E8A020" />
              <StatCard icon={Clock}
                        label={t('reports.stats.avg_delivery')}
                        value={resumen?.dias_promedio_entrega != null
                          ? `${resumen.dias_promedio_entrega} ${t('common.days')}` : '—'}
                        color={C.accent} />
            </div>

            {/* ── Gráficas ────────────────────────────────────────────────── */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

              {/* 1. Pacientes por mes */}
              <ChartCard title={t('reports.charts.by_month', { year: anio })}>
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={porMes} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EEF0F4" />
                    <XAxis dataKey="mes" tick={{ fontSize: 11, fill: C.textMd }} />
                    <YAxis tick={{ fontSize: 11, fill: C.textMd }} allowDecimals={false} />
                    <Tooltip content={<CustomTooltip />} />
                    <Bar dataKey="total" name={t('reports.charts.patients_series')} radius={[6, 6, 0, 0]}
                         fill="url(#gradBar)" />
                    <defs>
                      <linearGradient id="gradBar" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%"   stopColor={C.primary} />
                        <stop offset="100%" stopColor={C.accent}  />
                      </linearGradient>
                    </defs>
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>

              {/* 2. Tipos de prótesis (dona) */}
              <ChartCard title={t('reports.prosthesis_distribution')}>
                {tipos.length === 0 ? (
                  <p className="text-center py-16 text-sm" style={{ color: C.textMd }}>{t('reports.no_data')}</p>
                ) : (
                  <ResponsiveContainer width="100%" height={240}>
                    <PieChart>
                      <Pie data={tipos} dataKey="value" nameKey="name"
                           cx="50%" cy="50%" innerRadius={55} outerRadius={90}
                           paddingAngle={3} label={({ name, percent }) =>
                             `${name} ${(percent * 100).toFixed(0)}%`}
                           labelLine={false}>
                        {tipos.map((_, i) => (
                          <Cell key={i} fill={C.CHART[i % C.CHART.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v, n) => [v, n]} />
                      <Legend iconType="circle" iconSize={10}
                              formatter={v => <span style={{ fontSize: 12, color: C.textMd }}>{v}</span>} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>

              {/* 3. Subtipos más frecuentes */}
              <ChartCard title={t('reports.frequent_subtypes')}>
                {subtipos.length === 0 ? (
                  <p className="text-center py-16 text-sm" style={{ color: C.textMd }}>{t('reports.no_data')}</p>
                ) : (
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={subtipos} layout="vertical"
                              margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#EEF0F4" horizontal={false} />
                      <XAxis type="number" tick={{ fontSize: 11, fill: C.textMd }} allowDecimals={false} />
                      <YAxis type="category" dataKey="subtipo" width={130}
                             tick={{ fontSize: 11, fill: C.textMd }} />
                      <Tooltip content={<CustomTooltip />} />
                      <Bar dataKey="total" name={t('reports.charts.cases_series')} radius={[0, 6, 6, 0]}
                           fill={C.accent} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>

              {/* 4. Casos por estado */}
              <ChartCard title={t('reports.avg_days_by_status')}>
                {estados.length === 0 ? (
                  <p className="text-center py-16 text-sm" style={{ color: C.textMd }}>{t('reports.no_data')}</p>
                ) : (
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={estados} margin={{ top: 4, right: 16, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#EEF0F4" />
                      <XAxis dataKey="estado" tick={{ fontSize: 10, fill: C.textMd }} />
                      <YAxis yAxisId="left"  tick={{ fontSize: 11, fill: C.textMd }} allowDecimals={false} />
                      <YAxis yAxisId="right" orientation="right"
                             tick={{ fontSize: 11, fill: C.textMd }} />
                      <Tooltip content={<CustomTooltip />} />
                      <Bar yAxisId="left"  dataKey="total" name={t('reports.charts.patients_series')}
                           radius={[6, 6, 0, 0]} fill={C.primary} />
                      <Bar yAxisId="right" dataKey="dias"  name={t('reports.charts.avg_days_series')}
                           radius={[6, 6, 0, 0]} fill={C.accent} />
                      <Legend iconType="circle" iconSize={10}
                              formatter={v => <span style={{ fontSize: 12, color: C.textMd }}>{v}</span>} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>

            </div>

            {/* ── Pie de página ───────────────────────────────────────────── */}
            <p className="text-center text-xs mt-8" style={{ color: C.textMd }}>
              {t('reports.footer_updated')}{' '}
              {new Date().toLocaleDateString(i18n.language?.startsWith('en') ? 'en-US' : 'es-MX', {
                day: '2-digit', month: 'long', year: 'numeric'
              })}{' '}
              · {t('reports.footer_org')}
            </p>
          </>
        )}
      </div>
    </div>
  );
};

export default Reportes;
