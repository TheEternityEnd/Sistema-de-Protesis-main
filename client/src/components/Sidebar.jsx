import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Home, HelpCircle, LogOut, Users, UserCheck, ChevronLeft, ChevronRight, BarChart2, Bell, Settings } from 'lucide-react';
import axios from 'axios';
import LogoHeader from './LogoHeader';

const Sidebar = ({ currentView, onNavigate, onLogout, isOpen, setIsOpen, onOpenConfig }) => {
  const { t, i18n } = useTranslation();
  const [notiCount, setNotiCount] = useState(0);

  useEffect(() => {
    const parseCommitDate = (raw) => {
      if (raw == null || raw === '') return null;
      try {
        const isDateOnly = typeof raw === 'string' && (raw.endsWith('T00:00:00.000Z') || !raw.includes('T'));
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

    const fetchNotis = async () => {
      try {
        const res = await axios.get('/api/protesis/pacientes');
        const allDeliveries = res.data.filter(p => p.estado !== 'Entregado' && p.fecha_entrega_comprometida);
        
        // Filtrar solo las notificaciones urgentes
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        
        const urgentCount = allDeliveries.filter(p => {
          const commitDate = parseCommitDate(p.fecha_entrega_comprometida);
          if (!commitDate) return false;
          
          const isOverdue = commitDate < today;
          const diffDays = Math.ceil((commitDate - today) / (1000 * 60 * 60 * 24));
          const isToday = diffDays === 0;
          const isUrgent = diffDays > 0 && diffDays <= 3;
          
          return isOverdue || isToday || isUrgent;
        }).length;
        
        setNotiCount(urgentCount);
      } catch {
        /* contador de notificaciones opcional */
      }
    };
    fetchNotis();
    const id = setInterval(fetchNotis, 30000);
    return () => clearInterval(id);
  }, []);

  const navItems = [
    { id: 'dashboard',      icon: Home,       label: t('sidebar.dashboard') },
    { id: 'pacientes',      icon: Users,      label: t('sidebar.patients')  },
    { id: 'colaboradores',  icon: UserCheck,  label: i18n.resolvedLanguage?.startsWith('en') ? 'Collaborators' : 'Colaboradores' },
    { id: 'notificaciones', icon: Bell,       label: t('sidebar.notifications'), badge: notiCount },
    { id: 'reportes',       icon: BarChart2,  label: t('sidebar.reports') },
    { id: 'ayuda',          icon: HelpCircle, label: t('sidebar.help')      },
  ];

  return (
    <aside
      style={{ backgroundColor: 'var(--c-primary)', width: isOpen ? '220px' : '60px' }}
      className="fixed top-0 left-0 h-screen flex flex-col z-40 transition-all duration-200 shadow-lg"
    >
      {/* Toggle — ahora dentro del header del sidebar */}
      <div className={`h-16 flex items-center flex-shrink-0 px-3
                       ${isOpen ? 'justify-between' : 'justify-center'}`}
           style={{ borderBottom: '1px solid rgba(255,255,255,0.12)' }}>

        {/* Logo (solo visible cuando está abierto) */}
        {isOpen && <LogoHeader size="large" />}

        {/* Botón toggle */}
        <button
          onClick={() => setIsOpen(!isOpen)}
          title={isOpen ? t('sidebar.hide_menu') : t('sidebar.show_menu')}
          className="w-8 h-8 rounded-lg flex items-center justify-center
                     transition hover:bg-white/15 flex-shrink-0"
          style={{ color: 'rgba(255,255,255,0.85)' }}
        >
          {isOpen ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
        </button>
      </div>

      {/* Nombre del sistema (solo si está abierto) */}
      {isOpen && (
        <div className="px-4 pt-3 pb-1">
          <p className="text-[10px] font-semibold uppercase tracking-widest"
             style={{ color: 'rgba(255,255,255,0.5)' }}>
            {t('branding.system_name')}
          </p>
        </div>
      )}

      {/* Nav */}
      <nav className="flex-1 p-2 space-y-0.5 mt-2">
        {navItems.map(({ id, icon, label, badge }) => {
          const Icon = icon;
          const active = currentView === id;
          return (
            <button
              key={id}
              onClick={() => onNavigate(id)}
              title={!isOpen ? label : undefined}
              style={active
                ? { backgroundColor: 'rgba(255,255,255,0.18)', color: '#fff' }
                : { color: 'rgba(255,255,255,0.75)' }
              }
              className={`w-full flex items-center gap-3 py-2.5 px-3 rounded-lg text-sm font-medium relative
                          transition hover:bg-white/10 hover:text-white
                          ${!isOpen ? 'justify-center' : ''}`}
            >
              <div className="relative">
                <Icon size={17} className="flex-shrink-0" />
                {!isOpen && badge > 0 && (
                  <span className="absolute -top-1.5 -right-2 bg-red-500 text-white text-[9px] font-bold px-1 min-w-[14px] h-[14px] rounded-full flex items-center justify-center">
                    {badge}
                  </span>
                )}
              </div>
              {isOpen && <span className="truncate">{label}</span>}
              {isOpen && badge > 0 && (
                <span className="ml-auto bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full flex-shrink-0">
                  {badge}
                </span>
              )}
              {active && isOpen && !badge && (
                <span className="ml-auto w-1.5 h-1.5 rounded-full bg-white/80 flex-shrink-0" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer */}
      <div className="p-2 space-y-0.5 flex-shrink-0"
           style={{ borderTop: '1px solid rgba(255,255,255,0.12)' }}>
        <button
          onClick={onOpenConfig}
          title={!isOpen ? t('settings.label') : undefined}
          style={{ color: 'rgba(255,255,255,0.65)' }}
          className={`w-full flex items-center gap-3 py-2.5 px-3 rounded-lg text-sm font-medium
                      hover:bg-white/10 hover:text-white transition
                      ${!isOpen ? 'justify-center' : ''}`}
        >
          <Settings size={17} className="flex-shrink-0" />
          {isOpen && <span>{t('settings.label')}</span>}
        </button>
        <button
          onClick={onLogout}
          title={!isOpen ? t('sidebar.logout') : undefined}
          style={{ color: 'rgba(255,255,255,0.65)' }}
          className={`w-full flex items-center gap-3 py-2.5 px-3 rounded-lg text-sm font-medium
                      hover:bg-red-500/20 hover:text-red-200 transition
                      ${!isOpen ? 'justify-center' : ''}`}
        >
          <LogOut size={17} className="flex-shrink-0" />
          {isOpen && <span>{t('sidebar.logout')}</span>}
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
