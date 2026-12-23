import React from 'react';
import { useTranslation } from 'react-i18next';
import { HelpCircle, MessageSquare, Search, PlusCircle, CheckCircle2, FileText, BarChart2, Bot } from 'lucide-react';
import LogoHeader from '../src/components/LogoHeader';

const Ayuda = () => {
  const { t } = useTranslation();

  const faqs = [
    {
      icon: PlusCircle,
      q: t('help.q1'),
      a: t('help.a1'),
      primary: true,
    },
    {
      icon: Search,
      q: t('help.q2'),
      a: t('help.a2'),
      primary: false,
    },
    {
      icon: CheckCircle2,
      q: t('help.q3'),
      a: t('help.a3'),
      primary: false,
    },
    {
      icon: FileText,
      q: t('help.q4'),
      a: t('help.a4'),
      primary: false,
    },
    {
      icon: BarChart2,
      q: t('help.q5'),
      a: t('help.a5'),
      primary: false,
    },
    {
      icon: Bot,
      q: t('help.q6'),
      a: t('help.a6'),
      primary: false,
    },
  ];

  return (
    <div className="min-h-screen font-sans relative overflow-hidden"
         style={{ backgroundColor: 'var(--c-bg)' }}>

      {/* Halos de fondo con colores corporativos */}
      <div className="absolute top-0 right-0 w-[40rem] h-[40rem] rounded-full blur-3xl -z-10 translate-x-1/3 -translate-y-1/3 pointer-events-none"
           style={{ backgroundColor: 'rgba(43,122,140,0.07)' }} />
      <div className="absolute bottom-0 left-0 w-[30rem] h-[30rem] rounded-full blur-3xl -z-10 -translate-x-1/2 translate-y-1/2 pointer-events-none"
           style={{ backgroundColor: 'rgba(74,173,160,0.06)' }} />

      <div className="p-8 max-w-5xl mx-auto mt-4">

        {/* ── Header ──────────────────────────────────────────────── */}
        <div className="mb-12 text-center max-w-2xl mx-auto flex flex-col items-center">
          <div className="mb-6">
            <LogoHeader size="large" />
          </div>

          {/* Badge */}
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full mb-5 text-xs font-bold uppercase tracking-widest"
               style={{ backgroundColor: '#E8F4F8', color: 'var(--c-primary)', border: '1px solid #C5DFE8' }}>
            <HelpCircle size={13} />
            {t('help.title')}
          </div>

          <h1 className="text-4xl md:text-5xl font-black tracking-tighter mb-3"
              style={{ color: 'var(--c-text)' }}>
            {t('help.title')}
          </h1>
          <p className="text-lg font-medium"
             style={{ color: 'var(--c-text-md)' }}>
            {t('help.subtitle')}
          </p>
        </div>

        {/* ── FAQs ─────────────────────────────────────────────────── */}
        <div className="space-y-5">
          {faqs.map((faq, idx) => {
            const Icon = faq.icon;
            return (
              <div
                key={idx}
                className="bg-white p-8 rounded-2xl shadow-sm hover:shadow-md hover:-translate-y-0.5
                           transition-all duration-300 group relative overflow-hidden"
                style={{ border: '1px solid var(--c-border)' }}
              >
                {/* Barra lateral con degradado corporativo */}
                <div
                  className="absolute left-0 top-0 w-1 h-full opacity-0 group-hover:opacity-100 transition-opacity"
                  style={{
                    backgroundImage: faq.primary
                      ? 'linear-gradient(to bottom, var(--c-primary), var(--c-accent))'
                      : 'linear-gradient(to bottom, var(--c-accent), var(--c-primary-lt))',
                  }}
                />

                <div className="flex gap-6 items-start">
                  {/* Ícono */}
                  <div
                    className="w-13 h-13 rounded-xl flex-shrink-0 flex items-center justify-center
                                border shadow-sm transition-all duration-300"
                    style={{
                      width: '3.25rem',
                      height: '3.25rem',
                      backgroundColor: faq.primary ? '#E8F4F8' : '#E6F7F5',
                      color: faq.primary ? 'var(--c-primary)' : 'var(--c-accent)',
                      borderColor: faq.primary ? '#C5DFE8' : '#B2DDD9',
                    }}
                    onMouseEnter={e => {
                      e.currentTarget.style.backgroundColor = faq.primary ? 'var(--c-primary)' : 'var(--c-accent)';
                      e.currentTarget.style.color = '#fff';
                    }}
                    onMouseLeave={e => {
                      e.currentTarget.style.backgroundColor = faq.primary ? '#E8F4F8' : '#E6F7F5';
                      e.currentTarget.style.color = faq.primary ? 'var(--c-primary)' : 'var(--c-accent)';
                    }}
                  >
                    <Icon size={22} />
                  </div>

                  <div>
                    <h3 className="text-xl font-bold tracking-tight mb-2"
                        style={{ color: 'var(--c-text)' }}>
                      {faq.q}
                    </h3>
                    <p className="font-medium leading-relaxed"
                       style={{ color: 'var(--c-text-md)' }}>
                      {faq.a}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* ── Contacto / CTA ───────────────────────────────────────── */}
        <div
          className="mt-12 p-10 rounded-2xl text-center relative overflow-hidden"
          style={{
            backgroundImage: 'linear-gradient(135deg, var(--c-primary) 0%, var(--c-primary-lt) 50%, var(--c-accent) 100%)',
            boxShadow: '0 12px 40px rgba(43,122,140,0.28)',
          }}
        >
          {/* Textura sutil */}
          <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-10 pointer-events-none" />

          {/* Halo decorativo */}
          <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/3 pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-48 h-48 bg-white/10 rounded-full blur-3xl translate-y-1/2 -translate-x-1/3 pointer-events-none" />

          <div className="relative z-10 flex flex-col items-center">
            <div className="w-14 h-14 bg-white/20 backdrop-blur-md rounded-2xl flex items-center justify-center
                            border border-white/25 mb-5 shadow-inner">
              <MessageSquare size={28} className="text-white animate-bounce" />
            </div>

            <h3 className="text-2xl font-black text-white tracking-tight mb-2">
              {t('help.cta.title')}
            </h3>
            <p className="text-white/80 font-medium max-w-md mx-auto mb-6 leading-relaxed">
              {t('help.cta.intro')}{' '}
              <b className="text-white">{t('help.cta.ai_name')}</b>. {t('help.cta.instructions')}
            </p>

            <div className="inline-flex items-center gap-2 bg-white/20 backdrop-blur-md text-white
                            px-6 py-2.5 rounded-full font-bold border border-white/30 text-sm">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_6px_rgba(52,211,153,0.8)]" />
              {t('help.cta.status_online')}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};

export default Ayuda;
