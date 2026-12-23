import React, { useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Trash2, RefreshCw } from 'lucide-react';

/**
 * ManiquiVector — versión premium híbrida.
 * - Modo Presets: Permite seleccionar Cadera, Rodillas o Piernas directo en el maniquí.
 * - Modo Dibujo Libre: Si el subtipo es "Otra / Especificar", se activa automáticamente 
 *   el canvas de dibujo libre para trazar cualquier área del cuerpo libremente.
 */
const ManiquiVector = ({ 
  onDraw, 
  onSideDetected, 
  initialPath = '', 
  readOnly = false,
  tipoProtesis = '',
  subtipoProtesis = '',
  ladoAfectado = '',
  onChange
}) => {
  const { t } = useTranslation();
  const svgRef = useRef(null);
  
  // Estados para modo de dibujo libre (activo cuando subtipo es "Otra" u otro personalizado)
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentPath, setCurrentPath] = useState(initialPath);
  const [prevInitialPath, setPrevInitialPath] = useState(initialPath);

  if (initialPath !== prevInitialPath) {
    setPrevInitialPath(initialPath);
    setCurrentPath(initialPath);
  }

  // Determinar si es modo "Otra" (cualquier subtipo que no sea preset clínico)
  const isOtherMode = subtipoProtesis !== '' && !['Cadera', 'Rodilla', 'Pierna Transfemoral'].includes(subtipoProtesis);

  // Determinar qué presets están activos
  const isHipActive = subtipoProtesis === 'Cadera';
  const isLeftLegActive = subtipoProtesis === 'Pierna Transfemoral' && (ladoAfectado === 'Izquierdo' || ladoAfectado === 'Bilateral');
  const isRightLegActive = subtipoProtesis === 'Pierna Transfemoral' && (ladoAfectado === 'Derecho' || ladoAfectado === 'Bilateral');
  const isLeftKneeActive = subtipoProtesis === 'Rodilla' && (ladoAfectado === 'Izquierdo' || ladoAfectado === 'Bilateral');
  const isRightKneeActive = subtipoProtesis === 'Rodilla' && (ladoAfectado === 'Derecho' || ladoAfectado === 'Bilateral');

  /* Convierte coordenadas del evento a coordenadas del SVG */
  const getSVGCoords = (e) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const pt   = svg.createSVGPoint();
    const src  = e.touches ? e.touches[0] : e;
    pt.x = src.clientX;
    pt.y = src.clientY;
    const { x, y } = pt.matrixTransform(svg.getScreenCTM().inverse());
    return { x, y };
  };

  const detectSide = (path) => {
    if (!path) return null;
    const matches = path.match(/[ML] ([\d.]+)/g);
    if (!matches || matches.length === 0) return null;

    const values   = matches.map(m => parseFloat(m.split(' ')[1]));
    const total    = values.length;
    const leftPts  = values.filter(x => x < 150).length;
    const rightPts = values.filter(x => x > 150).length;

    const leftPct  = leftPts  / total;
    const rightPct = rightPts / total;

    if (leftPct >= 0.15 && rightPct >= 0.15) return 'Bilateral';
    return leftPct > rightPct ? 'Izquierdo' : 'Derecho';
  };

  const startDraw = (e) => {
    if (readOnly || !isOtherMode) return;
    e.preventDefault();
    setIsDrawing(true);
    const { x, y } = getSVGCoords(e);
    const newPath = `${currentPath}${currentPath ? ' ' : ''}M ${x} ${y}`;
    setCurrentPath(newPath);
  };

  const draw = (e) => {
    if (!isDrawing || readOnly || !isOtherMode) return;
    e.preventDefault();
    const { x, y } = getSVGCoords(e);
    const newPath = `${currentPath} L ${x} ${y}`;
    setCurrentPath(newPath);
  };

  const endDraw = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    if (onDraw) onDraw(currentPath);
    if (onChange) {
      onChange({ trazo_maniqui: currentPath });
    }
    const side = detectSide(currentPath);
    if (onSideDetected && side) onSideDetected(side);
  };

  // Función para regenerar el path de dibujo correspondiente a los presets
  const generatePath = (subtipo, lado) => {
    if (!subtipo) return '';
    
    if (subtipo === 'Cadera') {
      return "M 115 275 Q 150 295 185 275 Q 150 260 115 275";
    }
    
    if (subtipo === 'Pierna Transfemoral') {
      if (lado === 'Bilateral') {
        return "M 108 337 L 130 337 M 119 300 L 119 374 M 170 337 L 192 337 M 181 300 L 181 374";
      }
      if (lado === 'Izquierdo') {
        return "M 108 337 L 130 337 M 119 300 L 119 374";
      }
      if (lado === 'Derecho') {
        return "M 170 337 L 192 337 M 181 300 L 181 374";
      }
    }
    
    if (subtipo === 'Rodilla') {
      if (lado === 'Bilateral') {
        return "M 106 392 A 13 13 0 1 1 132 392 A 13 13 0 1 1 106 392 M 168 392 A 13 13 0 1 1 194 392 A 13 13 0 1 1 168 392";
      }
      if (lado === 'Izquierdo') {
        return "M 106 392 A 13 13 0 1 1 132 392 A 13 13 0 1 1 106 392";
      }
      if (lado === 'Derecho') {
        return "M 168 392 A 13 13 0 1 1 194 392 A 13 13 0 1 1 168 392";
      }
    }
    return '';
  };

  const handleZoneClick = (zone) => {
    if (readOnly || !onChange) return;

    let nextTipo = tipoProtesis;
    let nextSubtipo = subtipoProtesis;
    let nextLado = ladoAfectado;

    if (zone === 'Cadera') {
      if (isHipActive) {
        nextTipo = '';
        nextSubtipo = '';
        nextLado = '';
      } else {
        nextTipo = 'Interna';
        nextSubtipo = 'Cadera';
        nextLado = 'Bilateral';
      }
    } else if (zone === 'PiernaIzquierda') {
      if (subtipoProtesis !== 'Pierna Transfemoral' || !ladoAfectado) {
        nextTipo = 'Externa';
        nextSubtipo = 'Pierna Transfemoral';
        nextLado = 'Izquierdo';
      } else {
        if (ladoAfectado === 'Izquierdo') {
          nextTipo = '';
          nextSubtipo = '';
          nextLado = '';
        } else if (ladoAfectado === 'Bilateral') {
          nextLado = 'Derecho';
        } else {
          nextLado = 'Bilateral';
        }
      }
    } else if (zone === 'PiernaDerecha') {
      if (subtipoProtesis !== 'Pierna Transfemoral' || !ladoAfectado) {
        nextTipo = 'Externa';
        nextSubtipo = 'Pierna Transfemoral';
        nextLado = 'Derecho';
      } else {
        if (ladoAfectado === 'Derecho') {
          nextTipo = '';
          nextSubtipo = '';
          nextLado = '';
        } else if (ladoAfectado === 'Bilateral') {
          nextLado = 'Izquierdo';
        } else {
          nextLado = 'Bilateral';
        }
      }
    } else if (zone === 'RodillaIzquierda') {
      if (subtipoProtesis !== 'Rodilla' || !ladoAfectado) {
        nextTipo = 'Interna';
        nextSubtipo = 'Rodilla';
        nextLado = 'Izquierdo';
      } else {
        if (ladoAfectado === 'Izquierdo') {
          nextTipo = '';
          nextSubtipo = '';
          nextLado = '';
        } else if (ladoAfectado === 'Bilateral') {
          nextLado = 'Derecho';
        } else {
          nextLado = 'Bilateral';
        }
      }
    } else if (zone === 'RodillaDerecha') {
      if (subtipoProtesis !== 'Rodilla' || !ladoAfectado) {
        nextTipo = 'Interna';
        nextSubtipo = 'Rodilla';
        nextLado = 'Derecho';
      } else {
        if (ladoAfectado === 'Derecho') {
          nextTipo = '';
          nextSubtipo = '';
          nextLado = '';
        } else if (ladoAfectado === 'Bilateral') {
          nextLado = 'Izquierdo';
        } else {
          nextLado = 'Bilateral';
        }
      }
    }

    const nextPath = generatePath(nextSubtipo, nextLado);

    onChange({
      tipo_protesis: nextTipo,
      subtipo_protesis: nextSubtipo,
      lado_afectado: nextLado,
      trazo_maniqui: nextPath
    });

    if (onDraw) onDraw(nextPath);
    if (onSideDetected) onSideDetected(nextLado);
  };

  const handleReset = (e) => {
    e.preventDefault();
    if (readOnly || !onChange) return;
    setCurrentPath('');
    onChange({
      tipo_protesis: '',
      subtipo_protesis: '',
      lado_afectado: '',
      trazo_maniqui: ''
    });
    if (onDraw) onDraw('');
    if (onSideDetected) onSideDetected('');
  };

  return (
    <div className="w-full flex flex-col items-center gap-3">

      {/* Inyección de Estilos CSS para animación de pulso neón */}
      <style>{`
        @keyframes pulseRedActive {
          0% {
            opacity: 0.55;
          }
          50% {
            opacity: 0.95;
          }
          100% {
            opacity: 0.55;
          }
        }
        .active-pulse-zone {
          animation: pulseRedActive 2s infinite ease-in-out;
          will-change: opacity;
        }
        .non-scrollable {
          touch-action: none;
        }
      `}</style>

      {/* Canvas del maniquí */}
      <div 
        className="relative w-full bg-slate-50 border border-slate-200 rounded-xl overflow-hidden shadow-sm"
        style={{ cursor: readOnly ? 'default' : (isOtherMode ? 'crosshair' : 'pointer') }}
      >
        <svg
          ref={svgRef}
          viewBox="0 60 300 480"
          className="w-full non-scrollable"
          {...((!readOnly && isOtherMode) ? {
            onMouseDown: startDraw,
            onMouseMove: draw,
            onMouseUp: endDraw,
            onMouseLeave: endDraw,
            onTouchStart: startDraw,
            onTouchMove: draw,
            onTouchEnd: endDraw
          } : {})}
        >
          {/* Línea central de referencia */}
          <line x1="150" y1="0" x2="150" y2="600"
                stroke="#e2e8f0" strokeWidth="1" strokeDasharray="6,6" />

          {/* Etiquetas Izquierdo / Derecho */}
          <text x="40"  y="18" fontSize="11" fill="#94a3b8" fontFamily="sans-serif" textAnchor="middle">{t('mannequin.left_abbr')}</text>
          <text x="260" y="18" fontSize="11" fill="#94a3b8" fontFamily="sans-serif" textAnchor="middle">{t('mannequin.right_abbr')}</text>

          {/* Imagen del maniquí */}
          <image
            href="/protesis/maniqui_clinico.png"
            x="-50" y="-20"
            width="400" height="650"
            preserveAspectRatio="xMidYMid meet"
            opacity="0.9"
            style={{ pointerEvents: 'none' }}
          />

          {/* Trazo — Recorrido visual en color rojo neón premium (solo en dibujo libre "Otra") */}
          {isOtherMode && currentPath && (
            <path
              d={currentPath}
              fill="none"
              stroke="#dc2626"
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.95"
              filter="drop-shadow(0px 0px 4px rgba(220, 38, 38, 0.6))"
              style={{ pointerEvents: 'none' }}
            />
          )}

          {/* REGIONES INTERACTIVAS CLICKEABLES (Activas si NO es modo de dibujo libre) */}
          {!isOtherMode && (
            <g style={{ transition: 'all 0.3s ease' }}>
              
              {/* Cadera */}
              {(isHipActive || !readOnly) && (
                <>
                  <ellipse 
                    cx="150" cy="275" rx="38" ry="16"
                    fill={isHipActive ? "rgba(239, 68, 68, 0.45)" : "rgba(148, 163, 184, 0.03)"}
                    stroke={isHipActive ? "#ef4444" : "rgba(148, 163, 184, 0.3)"}
                    strokeWidth={isHipActive ? "2.5" : "1"}
                    strokeDasharray={isHipActive ? "0" : "4,4"}
                    style={{ cursor: readOnly ? 'default' : 'pointer', transition: 'all 0.2s ease', pointerEvents: readOnly ? 'none' : 'auto' }}
                    onClick={readOnly ? null : () => handleZoneClick('Cadera')}
                    className={isHipActive ? "active-pulse-zone" : "hover:fill-red-500/10 hover:stroke-red-500 transition-colors"}
                  />
                  <text x="150" y="278" fontSize="8" fontWeight="black" fill={isHipActive ? "#dc2626" : "#94a3b8"} textAnchor="middle" style={{ pointerEvents: 'none', userSelect: 'none' }}>
                    {t('mannequin.hip', { defaultValue: 'CADERA' })}
                  </text>
                </>
              )}

              {/* Pierna Izquierda (Thigh Left) */}
              {(isLeftLegActive || !readOnly) && (
                <>
                  <rect 
                    x="108" y="300" width="22" height="74" rx="11"
                    fill={isLeftLegActive ? "rgba(239, 68, 68, 0.45)" : "rgba(148, 163, 184, 0.03)"}
                    stroke={isLeftLegActive ? "#ef4444" : "rgba(148, 163, 184, 0.3)"}
                    strokeWidth={isLeftLegActive ? "2.5" : "1"}
                    strokeDasharray={isLeftLegActive ? "0" : "4,4"}
                    style={{ cursor: readOnly ? 'default' : 'pointer', transition: 'all 0.2s ease', pointerEvents: readOnly ? 'none' : 'auto' }}
                    onClick={readOnly ? null : () => handleZoneClick('PiernaIzquierda')}
                    className={isLeftLegActive ? "active-pulse-zone" : "hover:fill-red-500/10 hover:stroke-red-500 transition-colors"}
                  />
                  <text x="119" y="341" fontSize="7" fontWeight="black" fill={isLeftLegActive ? "#dc2626" : "#94a3b8"} textAnchor="middle" style={{ pointerEvents: 'none', userSelect: 'none' }}>
                    {t('mannequin.leg', { defaultValue: 'PIERNA' })}
                  </text>
                </>
              )}

              {/* Pierna Derecha (Thigh Right) */}
              {(isRightLegActive || !readOnly) && (
                <>
                  <rect 
                    x="170" y="300" width="22" height="74" rx="11"
                    fill={isRightLegActive ? "rgba(239, 68, 68, 0.45)" : "rgba(148, 163, 184, 0.03)"}
                    stroke={isRightLegActive ? "#ef4444" : "rgba(148, 163, 184, 0.3)"}
                    strokeWidth={isRightLegActive ? "2.5" : "1"}
                    strokeDasharray={isRightLegActive ? "0" : "4,4"}
                    style={{ cursor: readOnly ? 'default' : 'pointer', transition: 'all 0.2s ease', pointerEvents: readOnly ? 'none' : 'auto' }}
                    onClick={readOnly ? null : () => handleZoneClick('PiernaDerecha')}
                    className={isRightLegActive ? "active-pulse-zone" : "hover:fill-red-500/10 hover:stroke-red-500 transition-colors"}
                  />
                  <text x="181" y="341" fontSize="7" fontWeight="black" fill={isRightLegActive ? "#dc2626" : "#94a3b8"} textAnchor="middle" style={{ pointerEvents: 'none', userSelect: 'none' }}>
                    {t('mannequin.leg', { defaultValue: 'PIERNA' })}
                  </text>
                </>
              )}

              {/* Rodilla Izquierda (Knee Left) */}
              {(isLeftKneeActive || !readOnly) && (
                <>
                  <circle 
                    cx="119" cy="392" r="13"
                    fill={isLeftKneeActive ? "rgba(239, 68, 68, 0.45)" : "rgba(148, 163, 184, 0.03)"}
                    stroke={isLeftKneeActive ? "#ef4444" : "rgba(148, 163, 184, 0.3)"}
                    strokeWidth={isLeftKneeActive ? "2.5" : "1"}
                    strokeDasharray={isLeftKneeActive ? "0" : "4,4"}
                    style={{ cursor: readOnly ? 'default' : 'pointer', transition: 'all 0.2s ease', pointerEvents: readOnly ? 'none' : 'auto' }}
                    onClick={readOnly ? null : () => handleZoneClick('RodillaIzquierda')}
                    className={isLeftKneeActive ? "active-pulse-zone" : "hover:fill-red-500/10 hover:stroke-red-500 transition-colors"}
                  />
                  <text x="119" y="395.5" fontSize="6" fontWeight="black" fill={isLeftKneeActive ? "#dc2626" : "#94a3b8"} textAnchor="middle" style={{ pointerEvents: 'none', userSelect: 'none' }}>
                    ROD.
                  </text>
                </>
              )}

              {/* Rodilla Derecha (Knee Right) */}
              {(isRightKneeActive || !readOnly) && (
                <>
                  <circle 
                    cx="181" cy="392" r="13"
                    fill={isRightKneeActive ? "rgba(239, 68, 68, 0.45)" : "rgba(148, 163, 184, 0.03)"}
                    stroke={isRightKneeActive ? "#ef4444" : "rgba(148, 163, 184, 0.3)"}
                    strokeWidth={isRightKneeActive ? "2.5" : "1"}
                    strokeDasharray={isRightKneeActive ? "0" : "4,4"}
                    style={{ cursor: readOnly ? 'default' : 'pointer', transition: 'all 0.2s ease', pointerEvents: readOnly ? 'none' : 'auto' }}
                    onClick={readOnly ? null : () => handleZoneClick('RodillaDerecha')}
                    className={isRightKneeActive ? "active-pulse-zone" : "hover:fill-red-500/10 hover:stroke-red-500 transition-colors"}
                  />
                  <text x="181" y="395.5" fontSize="6" fontWeight="black" fill={isRightKneeActive ? "#dc2626" : "#94a3b8"} textAnchor="middle" style={{ pointerEvents: 'none', userSelect: 'none' }}>
                    ROD.
                  </text>
                </>
              )}
            </g>
          )}
        </svg>

        {/* Botón Borrar en Dibujo Libre */}
        {!readOnly && isOtherMode && currentPath && (
          <button
            type="button"
            onClick={handleReset}
            className="absolute top-3 right-3 flex items-center gap-1.5 text-[10px] font-bold text-red-600 hover:text-white hover:bg-red-500 bg-white/95 backdrop-blur px-3 py-1.5 rounded-lg border border-red-200 shadow-sm transition-all group"
          >
            <Trash2 size={13} className="group-hover:scale-110 transition-transform" />
            {t('mannequin.clear', { defaultValue: 'Borrar trazo' })}
          </button>
        )}

        {/* Botón Reiniciar en Presets */}
        {!readOnly && !isOtherMode && (subtipoProtesis || ladoAfectado) && (
          <button
            type="button"
            onClick={handleReset}
            className="absolute top-3 right-3 flex items-center gap-1.5 text-[10px] font-bold text-slate-500 hover:text-red-600 bg-white/95 backdrop-blur px-2.5 py-1.5 rounded-xl border border-slate-200/80 shadow-sm transition-all group"
          >
            <RefreshCw size={12} className="group-hover:rotate-180 transition-transform duration-300" />
            {t('mannequin.reset', { defaultValue: 'Reiniciar' })}
          </button>
        )}
      </div>

      {/* Instrucción Dinámica según el modo */}
      <div className="w-full flex items-center justify-center text-center mt-1">
        <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">
          {readOnly
            ? t('mannequin.readonly_hint', { defaultValue: 'ZONAS AFECTADAS SELECCIONADAS' })
            : isOtherMode
              ? t('mannequin.draw_hint', { defaultValue: 'DIBUJA EL ÁREA DE LA PRÓTESIS LIBREMENTE SOBRE EL MANIQUÍ' })
              : t('mannequin.interactive_hint', { defaultValue: 'Toca las zonas del maniquí para seleccionar' })}
        </p>
      </div>
    </div>
  );
};

export default ManiquiVector;
