import React, { useState } from 'react';
import { User, Lock, ArrowRight, ShieldCheck, Activity, Globe } from 'lucide-react';
import axios from 'axios';
import { useTranslation } from 'react-i18next';

const Login = ({ onLoginSuccess }) => {
    const { t, i18n } = useTranslation();
    
    const toggleLanguage = () => {
        const newLang = i18n.language.startsWith('es') ? 'en' : 'es';
        i18n.changeLanguage(newLang);
    };
    const [formData, setFormData] = useState({
        usuario: '',
        password: ''
    });
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [rememberMe, setRememberMe] = useState(false);

    const handleChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsLoading(true);
        setError('');
        
        try {
            const response = await axios.post('/api/protesis/login', formData);
            if (response.data.success) {
                onLoginSuccess(response.data.user, rememberMe);
            }
        } catch {
            setError(t('login.error_login'));
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#090f1a] flex items-center justify-center p-6 md:p-12 font-sans relative overflow-hidden">
            {/* Decoración de fondo premium */}
            <div className="absolute top-0 left-0 w-full h-full overflow-hidden">
                <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] rounded-full blur-[140px] animate-pulse"
                     style={{ backgroundColor: 'rgba(43,122,140,0.25)' }}></div>
                <div className="absolute bottom-[-20%] right-[-10%] w-[50%] h-[50%] rounded-full blur-[140px]"
                     style={{ backgroundColor: 'rgba(74,173,160,0.15)' }}></div>
                <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/carbon-fibre.png')] opacity-10"></div>
            </div>

            {/* Selector de idioma superior derecho */}
            <button 
                onClick={toggleLanguage}
                className="absolute top-6 right-6 z-20 flex items-center gap-2 bg-white/5 backdrop-blur-md
                           px-4 py-2 rounded-xl text-xs font-bold text-slate-300 border border-white/10
                           shadow-lg hover:text-white hover:bg-white/10 transition-all group"
            >
              <Globe size={16} className="group-hover:rotate-12 transition-transform"
                     style={{ color: 'var(--c-accent)' }} />
                {i18n.language.startsWith('es') ? t('sidebar.lang_en').toUpperCase() : t('sidebar.lang_es').toUpperCase()}
            </button>            <div className="max-w-5xl w-full flex flex-col lg:flex-row items-center justify-center gap-16 lg:gap-24 relative z-10 px-6">
                {/* Columna Izquierda: Branding */}
                <div className="w-full lg:w-auto text-left space-y-8 animate-in slide-in-from-left duration-700">
                    <div className="space-y-6">
                        <div className="inline-block">
                            <img 
                                src="/protesis/CC-Palabras-de-Esperanza-Logo-removebg-preview.png" 
                                alt="Palabras de Esperanza"
                                className="h-24 md:h-32 w-auto object-contain"
                                style={{ filter: 'drop-shadow(0 0 15px rgba(255, 255, 255, 0.7))' }}
                            />
                        </div>
                        <div className="space-y-2">
                            <h1 className="text-4xl md:text-6xl font-black text-white tracking-tighter leading-tight flex flex-col">
                                <span className="opacity-90">{t('login.title_1')}</span>
                                <span className="text-transparent bg-clip-text"
                                      style={{ backgroundImage: 'linear-gradient(to right, #4AADA0, #3D8FA0)' }}>
                                    {t('login.title_2')}
                                </span>
                            </h1>
                        </div>
                        <p className="text-slate-400 text-lg md:text-xl font-medium tracking-wide max-w-sm opacity-60 leading-relaxed">
                            {t('login.subtitle')}
                        </p>
                    </div>
                    
                    <div className="flex items-center gap-8 pt-2 opacity-50">
                        <div className="flex flex-col">
                            <span className="text-white font-bold text-xl tracking-tighter">100%</span>
                            <span className="text-slate-500 text-[9px] font-bold uppercase tracking-widest">{t('login.secure_badge')}</span>
                        </div>
                        <div className="w-px h-6 bg-white/10"></div>
                        <div className="flex flex-col">
                            <span className="text-white font-bold text-xl tracking-tighter">{t('login.secure_storage_title')}</span>
                            <span className="text-slate-500 text-[9px] font-bold uppercase tracking-widest">{t('login.secure_storage_subtitle')}</span>
                        </div>
                    </div>
                </div>

                {/* Columna Derecha: Tarjeta de Login */}
                <div className="w-full max-w-md animate-in slide-in-from-right duration-700">
                    <div className="bg-white/5 backdrop-blur-2xl p-10 rounded-[2.5rem] border border-white/10 shadow-2xl relative group">
                        <div className="absolute top-0 right-0 p-8">
                            <ShieldCheck size={20} className="text-teal-400 opacity-40" />
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-6 relative z-10">
                            <div className="mb-8">
                                <h2 className="text-2xl font-bold text-white mb-1">{t('login.clinical_access')}</h2>
                                <p className="text-slate-400 text-xs font-medium opacity-60">{t('login.prosthesis_management')}</p>
                            </div>

                            {error && (
                                <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-bold p-4 rounded-2xl text-center backdrop-blur-sm animate-shake">
                                    {error}
                                </div>
                            )}

                            <div className="space-y-5">
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">{t('login.user_label')}</label>
                                    <div className="relative group">
                                        <User className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-blue-400 transition-colors" size={18} />
                                        <input 
                                            required
                                            type="text" 
                                            name="usuario"
                                            value={formData.usuario}
                                            onChange={handleChange}
                                            placeholder={t('login.user_placeholder')}
                                            className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 pl-12 pr-4
                                                       text-white placeholder:text-slate-600 font-medium hover:bg-white/10
                                                       focus:outline-none transition-all"
                                            style={{ '--tw-ring-color': 'var(--c-primary-lt)' }}
                                            onFocus={e  => { e.target.style.borderColor='var(--c-primary-lt)'; e.target.style.boxShadow='0 0 0 3px rgba(61,143,160,0.3)'; }}
                                            onBlur={e   => { e.target.style.borderColor='rgba(255,255,255,0.1)'; e.target.style.boxShadow='none'; }}
                                        />
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">{t('login.pass_label')}</label>
                                    <div className="relative group">
                                        <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-blue-400 transition-colors" size={18} />
                                        <input 
                                            required
                                            type="password" 
                                            name="password"
                                            value={formData.password}
                                            onChange={handleChange}
                                            placeholder={t('login.pass_placeholder')}
                                            className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 pl-12 pr-4
                                                       text-white placeholder:text-slate-600 font-medium hover:bg-white/10
                                                       focus:outline-none transition-all"
                                            onFocus={e  => { e.target.style.borderColor='var(--c-primary-lt)'; e.target.style.boxShadow='0 0 0 3px rgba(61,143,160,0.3)'; }}
                                            onBlur={e   => { e.target.style.borderColor='rgba(255,255,255,0.1)'; e.target.style.boxShadow='none'; }}
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="flex items-center justify-between px-1">
                                <label className="flex items-center gap-2 cursor-pointer group">
                                    <input 
                                        type="checkbox" 
                                        checked={rememberMe}
                                        onChange={(e) => setRememberMe(e.target.checked)}
                                        className="w-4 h-4 rounded border-white/10 bg-white/5 text-blue-500 focus:ring-0 transition-all accent-blue-500 cursor-pointer" 
                                    />
                                    <span className="text-xs text-slate-400 group-hover:text-slate-300 transition-colors">{t('login.remember')}</span>
                                </label>
                                <a href="#" className="text-xs text-blue-400 font-bold hover:text-blue-300 transition-colors underline-offset-4 hover:underline">{t('login.forgot')}</a>
                            </div>

                            <button 
                                disabled={isLoading}
                                type="submit" 
                                className="w-full text-white font-bold py-4 rounded-2xl shadow-lg
                                           flex items-center justify-center gap-3 group
                                           transition-all hover:-translate-y-1 active:scale-95
                                           disabled:opacity-50 border border-white/10"
                                style={{ backgroundImage: 'linear-gradient(to right, var(--c-primary), var(--c-accent))' }}
                                onMouseEnter={e => e.currentTarget.style.backgroundImage='linear-gradient(to right, var(--c-primary-dk), var(--c-accent-dk))'}
                                onMouseLeave={e => e.currentTarget.style.backgroundImage='linear-gradient(to right, var(--c-primary), var(--c-accent))'}
                            >
                                {isLoading ? (
                                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                                ) : (
                                    <>
                                        <span className="tracking-widest uppercase text-sm">{t('login.submit')}</span>
                                        <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
                                    </>
                                )}
                            </button>
                        </form>
                    </div>

                    <div className="mt-8 text-center opacity-40">
                        <p className="text-slate-500 text-[9px] font-bold tracking-widest uppercase">
                            {t('login.footer')}
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Login;
