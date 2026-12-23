import { useState, useEffect } from 'react'
import Dashboard from '../Frontend/Dashboard'
import ListaPacientes from '../Frontend/ListaPacientes'
import EdicionProtegida from '../Frontend/EdicionProtegida';
import DetallePaciente from '../Frontend/Detalles_Paciente'
import Ayuda from '../Frontend/Ayuda'
import Reportes from '../Frontend/Reportes'
import Notificaciones from '../Frontend/Notificaciones'
import Colaboradores from '../Frontend/Colaboradores'
import Sidebar from './components/Sidebar'
import ChatBot from './components/ChatBot'
import SettingsModal from './components/SettingsModal'
import axios from 'axios'
import './index.css'

const ES_DESARROLLO_LOCAL =
  import.meta.env.DEV &&
  ['localhost', '127.0.0.1'].includes(window.location.hostname);

function App() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [localAuthFailed, setLocalAuthFailed] = useState(false)

  useEffect(() => {
    const redirigirSinSesion = () => {
      if (ES_DESARROLLO_LOCAL) {
        if (!sessionStorage.getItem('protesis_autologin_intentado')) {
          sessionStorage.setItem('protesis_autologin_intentado', '1');
          window.location.href = '/api/protesis/auto-login';
          return true;
        }
        sessionStorage.removeItem('protesis_autologin_intentado');
        setLocalAuthFailed(true);
        return false;
      }
      window.location.href = '/';
      return false;
    };

    const checkSession = async () => {
      let redirigiendo = false;
      try {
        const res = await axios.get('/api/protesis/usuario-activo');
        if (res.data && res.data.success && res.data.user) {
          sessionStorage.removeItem('protesis_autologin_intentado');
          setUser(res.data.user);
        } else {
          redirigiendo = redirigirSinSesion();
        }
      } catch (err) {
        console.error('Error al verificar sesión:', err);
        redirigiendo = redirigirSinSesion();
      } finally {
        if (!redirigiendo) {
          setLoading(false);
        }
      }
    };
    checkSession();
  }, []);
  const [currentView, setCurrentView] = useState(() => sessionStorage.getItem('protesis_current_view') || 'dashboard')
  const [selectedPatient, setSelectedPatient] = useState(null)
  const [isSidebarOpen, setIsSidebarOpen] = useState(true)
  const [refreshKey, setRefreshKey] = useState(0) // ADDED: Trigger list refreshes
  const [isChatEnabled, setIsChatEnabled] = useState(() => {
    const val = localStorage.getItem('protesis_chat_enabled');
    return val !== 'false';
  })
  const [isConfigOpen, setIsConfigOpen] = useState(false)
  const [autoRefresh, setAutoRefresh] = useState(() => {
    const val = localStorage.getItem('protesis_auto_refresh');
    return val !== 'false';
  })

  const toggleChatEnabled = () => {
    setIsChatEnabled(prev => {
      const newVal = !prev;
      localStorage.setItem('protesis_chat_enabled', String(newVal));
      return newVal;
    });
  }

  const toggleAutoRefresh = () => {
    setAutoRefresh(prev => {
      const newVal = !prev;
      localStorage.setItem('protesis_auto_refresh', String(newVal));
      return newVal;
    });
  }

  // Persistir la vista actual
  useEffect(() => {
    sessionStorage.setItem('protesis_current_view', currentView);
  }, [currentView]);

  // Modal de nueva evaluación / modificar
  const [modalEval, setModalEval] = useState(null)   // null | 'nueva' | 'modificar'
  // Modal de detalle del paciente
  const [modalDetalle, setModalDetalle] = useState(false)
  const handleLogout = async () => {
    try {
      await axios.post('/api/protesis/logout');
    } catch (err) {
      console.error('Error al cerrar sesión:', err);
    }
    setUser(null);
    localStorage.removeItem('protesis_user');
    sessionStorage.removeItem('protesis_user');
    sessionStorage.removeItem('protesis_autologin_intentado');
    window.location.href = '/';
  };

  const handleNavigate = (view, data = null) => {
    // ── Nueva Evaluación → modal ────────────────────────────────────────────
    if (view === 'nueva-evaluacion') {
      setModalEval('nueva');
      return;
    }

    // ── Modificar Paciente → modal ──────────────────────────────────────────
    if (view === 'modificar-paciente') {
      if (data) setSelectedPatient(data);
      setModalEval('modificar');
      return;
    }

    if (modalEval) {
      setModalEval(null);
      setRefreshKey(prev => prev + 1); // Trigger data refresh for edits AND creations
      if (data) {
        setSelectedPatient(data);
      }
      // Si regresa al detalle con datos frescos, reabrir el overlay de detalle
      if (view === 'detalle-paciente') {
        setModalDetalle(true);
      }
      return;
    }

    // ── Detalle del Paciente → overlay sobre la vista actual ────────────────
    if (view === 'detalle-paciente') {
      if (data) setSelectedPatient(data);
      setModalDetalle(true);
      return;
    }

    // ── Cerrar overlay de detalle ───────────────────────────────────────────
    if (modalDetalle) {
      setModalDetalle(false);
      if (data) setSelectedPatient(data);
      // Navegar explícitamente solo si piden una vista diferente a "volver"
      const isExplicit = view && view !== 'dashboard' && view !== 'detalle-paciente';
      if (isExplicit) setCurrentView(view);
      return;
    }

    // ── Navegación normal ───────────────────────────────────────────────────
    if (data) setSelectedPatient(data);
    setCurrentView(view);
  }

  const closeModal = () => setModalEval(null);
  const closeDetalle = () => setModalDetalle(false);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090f1a] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-slate-300">
          <div className="w-10 h-10 border-4 border-teal-500/30 border-t-teal-500 rounded-full animate-spin"></div>
          <span className="text-sm font-bold tracking-wider uppercase opacity-80">Verificando sesión...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    if (ES_DESARROLLO_LOCAL && localAuthFailed) {
      return (
        <div className="min-h-screen bg-[#090f1a] flex items-center justify-center p-6">
          <div className="bg-white/5 border border-white/10 rounded-2xl p-6 max-w-md text-center text-slate-200 space-y-4">
            <p className="text-sm font-semibold">No se pudo conectar con el servidor local para iniciar sesión.</p>
            <button
              type="button"
              onClick={() => { window.location.href = '/api/protesis/auto-login'; }}
              className="px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-bold hover:bg-teal-500 transition"
            >
              Reintentar conexión
            </button>
          </div>
        </div>
      );
    }
    return null;
  }

  return (
    <div className="font-sans antialiased text-slate-800 bg-slate-50 min-h-screen flex">
      {isChatEnabled && <ChatBot />}

      {/* Sidebar */}
      <Sidebar
        currentView={currentView}
        onNavigate={handleNavigate}
        onLogout={handleLogout}
        isOpen={isSidebarOpen}
        setIsOpen={setIsSidebarOpen}
        onOpenConfig={() => setIsConfigOpen(true)}
      />

      {/* Contenido principal */}
      <main className={`flex-1 min-h-screen relative transition-all duration-200 ${isSidebarOpen ? 'ml-56' : 'ml-16'}`}>
        {currentView === 'dashboard' && <Dashboard    onNavigate={handleNavigate} refreshKey={refreshKey} />}
        {currentView === 'pacientes' && <ListaPacientes onNavigate={handleNavigate} refreshKey={refreshKey} />}
        {currentView === 'colaboradores' && <Colaboradores onNavigate={handleNavigate} currentUser={user} />}
        {currentView === 'notificaciones' && <Notificaciones onNavigate={handleNavigate} refreshKey={refreshKey} />}
        {currentView === 'ayuda'     && <Ayuda />}
        {currentView === 'reportes'  && <Reportes refreshKey={refreshKey} />}
      </main>

      {/* ── Overlay: Detalle del Paciente ──────────────────────────────────── */}
      {modalDetalle && selectedPatient && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center"
          style={{
            backdropFilter: 'blur(8px) brightness(0.75)',
            backgroundColor: 'rgba(15,23,42,0.45)',
            animation: 'fadeIn 0.18s ease',
          }}
          onClick={closeDetalle}
        >
          {/* Botón X — fuera del contenido, esquina de la pantalla */}
          <button
            onClick={closeDetalle}
            className="absolute top-4 right-4 z-50 w-10 h-10 rounded-full bg-white border
                       border-slate-200 shadow-lg flex items-center justify-center text-slate-500
                       hover:text-slate-800 hover:shadow-xl transition-all"
            aria-label="Cerrar"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M1 1l12 12M13 1L1 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
            </svg>
          </button>

          {/* Ventana del detalle */}
          <div
            className="relative bg-slate-50 rounded-2xl shadow-2xl overflow-y-auto"
            style={{
              width: 'min(96vw, 1200px)',
              maxHeight: '94vh',
              animation: 'modalIn 0.22s cubic-bezier(0.34,1.56,0.64,1)',
            }}
            onClick={e => e.stopPropagation()}
          >
            <DetallePaciente
              paciente={selectedPatient}
              onNavigate={handleNavigate}
              refreshKey={refreshKey}
              forceRefresh={() => setRefreshKey(prev => prev + 1)}
            />
          </div>
        </div>
      )}

      {/* ── Modal: Nueva / Modificar Evaluación ────────────────────────────── */}
      {modalEval && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backdropFilter: 'blur(6px)', backgroundColor: 'rgba(15,23,42,0.55)' }}
        >
          <div className="absolute inset-0" onClick={closeModal} />
          <div
            className="relative w-full max-w-[96vw] max-h-[94vh] bg-slate-50 rounded-3xl shadow-2xl
           overflow-y-auto scroll-formulario flex flex-col"
            style={{ animation: 'modalIn 0.22s cubic-bezier(0.34,1.56,0.64,1)' }}
            onClick={e => e.stopPropagation()}
          >
            <button
              onClick={closeModal}
              className="absolute top-5 right-5 z-10 w-9 h-9 rounded-full bg-white border
                         border-slate-200 shadow-sm flex items-center justify-center text-slate-400
                         hover:text-slate-700 hover:border-slate-300 hover:shadow-md transition-all"
              aria-label="Cerrar"
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M1 1l12 12M13 1L1 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
              </svg>
            </button>
            <EdicionProtegida
              onNavigate={handleNavigate}
              pacienteAEditar={modalEval === 'modificar' ? selectedPatient : null}
              isModal={true}
            />
          </div>
        </div>
      )}

      {/* Settings Modal */}
      <SettingsModal
        isOpen={isConfigOpen}
        onClose={() => setIsConfigOpen(false)}
        isChatEnabled={isChatEnabled}
        onToggleChat={toggleChatEnabled}
        autoRefresh={autoRefresh}
        onToggleAutoRefresh={toggleAutoRefresh}
      />

      {/* Animaciones */}
      <style>{`
        @keyframes modalIn {
          from { opacity: 0; transform: scale(0.95) translateY(16px); }
          to   { opacity: 1; transform: scale(1)    translateY(0);    }
        }
        @keyframes fadeIn {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
      `}</style>
    </div>
  )
}

export default App
