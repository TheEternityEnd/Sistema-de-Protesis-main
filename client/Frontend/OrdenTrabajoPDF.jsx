import { jsPDF } from 'jspdf';

/**
 * Orden de Trabajo — Taller de Prótesis
 * Todo en una sola hoja A4 vertical (297mm).
 * Layout calculado para caber exactamente.
 */
export async function generarOrdenTrabajoPDF(paciente) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const PW = 210;
  const M  = 12;          // margen lateral
  const CW = PW - M * 2; // 186mm ancho útil

  async function loadImageAsBase64(url) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
      const blob = await response.blob();
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
    } catch (err) {
      console.error("Failed to fetch image as base64, falling back to canvas:", err);
      return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width  = img.naturalWidth;
          canvas.height = img.naturalHeight;
          try {
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0);
            resolve(canvas.toDataURL('image/png'));
          } catch (e) {
            resolve(null);
          }
        };
        img.onerror = () => resolve(null);
        img.src = url;
      });
    }
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────────
  const sf = (size, style = 'normal', rgb = [15, 23, 42]) => {
    doc.setFontSize(size);
    doc.setFont('helvetica', style);
    doc.setTextColor(...rgb);
  };
  const hl = (x1, y, x2, rgb = [203, 213, 225], lw = 0.25) => {
    doc.setDrawColor(...rgb); doc.setLineWidth(lw); doc.line(x1, y, x2, y);
  };
  const bx = (x, y, w, h, fill = [248, 250, 252], stroke = [203, 213, 225], r = 1.5) => {
    doc.setFillColor(...fill); doc.setDrawColor(...stroke);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, y, w, h, r, r, 'FD');
  };

  // Celda compacta: etiqueta 5pt arriba + valor 9pt abajo, h=12mm
  const calcH = (val, w) => {
    const lines = doc.splitTextToSize(val || '—', w - 5);
    return Math.max(12, 6 + (lines.length * 4.5));
  };

  // Celda compacta: dinámica si el texto es largo
  const celda = (label, val, x, y, w, forceH) => {
    sf(8.5, 'bold', [15, 23, 42]);
    const lines = doc.splitTextToSize(val || '—', w - 5);
    const h = forceH || calcH(val, w);
    bx(x, y, w, h);
    sf(5, 'bold', [148, 163, 184]);
    doc.text(label.toUpperCase(), x + 2.5, y + 4.5);
    sf(8.5, 'bold', val ? [15, 23, 42] : [203, 213, 225]);
    doc.text(lines, x + 2.5, y + 9);
    return h;
  };

  // Título de sección
  const seccion = (txt, y, rgb = [15, 118, 110]) => {
    sf(6.5, 'bold', rgb);
    doc.text(`▌  ${txt}`, M, y);
    hl(M, y + 2, PW - M, rgb, 0.4);
  };

  // ════════════════════════════════════════════════════════════════════
  //  ENCABEZADO — 24mm
  // ════════════════════════════════════════════════════════════════════
  doc.setFillColor(15, 118, 110);
  doc.rect(0, 0, PW, 22, 'F');
  doc.setFillColor(13, 148, 136);
  doc.rect(0, 20.5, PW, 1.5, 'F');

  // Logo
  const logoBase64 = await loadImageAsBase64('/protesis/CC-Palabras-de-Esperanza-Logo-removebg-preview.png');
  if (logoBase64) {
    doc.addImage(logoBase64, 'PNG', M, 2.5, 17, 17);
  } else {
    doc.setFillColor(255, 255, 255);
    doc.circle(M + 8, 11, 6.5, 'F');
    sf(7, 'bold', [15, 118, 110]);
    doc.text('PE', M + 8, 13.2, { align: 'center' });
  }

  // Títulos
  sf(10.5, 'bold', [255, 255, 255]);
  doc.text('Centro Comunitario  Palabras de Esperanza', M + 19, 10);
  sf(6.5, 'normal', [167, 243, 208]);
  doc.text('Taller de Prótesis  —  Orden de Trabajo', M + 19, 17);

  // Número orden (derecha)
  const ordenNum = `OT-${String(paciente.id || 0).padStart(5, '0')}`;
  sf(5.5, 'bold', [167, 243, 208]);
  doc.text('N° ORDEN', PW - M, 8.5, { align: 'right' });
  sf(11, 'bold', [255, 255, 255]);
  doc.text(ordenNum, PW - M, 16.5, { align: 'right' });

  // ════════════════════════════════════════════════════════════════════
  //  COORDENADA Y inicial y constantes
  // ════════════════════════════════════════════════════════════════════
  let y = 27;                          // arranque tras encabezado
  const GAP = 3;                       // separación entre secciones
  // ════════════════════════════════════════════════════════════════════
  //  SECCIÓN 1: PACIENTE — ~33mm
  // ════════════════════════════════════════════════════════════════════
  seccion('DATOS DEL PACIENTE', y);
  y += 4;

  const h1 = celda('Nombre del paciente', paciente.nombre_completo || '', M, y, CW);
  y += h1 + 3;

  const fmtDate = (d) => {
    if (!d) return '—';
    const isDateOnly = typeof d === 'string' && (d.endsWith('T00:00:00.000Z') || !d.includes('T'));
    const safeStr = isDateOnly ? d.split('T')[0] + 'T12:00:00' : d;
    return new Date(safeStr).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  const fechaInicio = paciente.fecha_aprobacion ? fmtDate(paciente.fecha_aprobacion) : 
                      paciente.fecha_registro ? fmtDate(paciente.fecha_registro) : '—';
  const fechaCompromiso = paciente.fecha_entrega_comprometida ? fmtDate(paciente.fecha_entrega_comprometida) : 'Por asignar';

  const w4 = (CW - 9) / 4;
  const r0_h = Math.max(
    calcH(`PX-${String(paciente.id || 0).padStart(4, '0')}`, w4),
    calcH(paciente.edad ? `${paciente.edad} años` : '', w4),
    calcH(fechaInicio, w4),
    calcH(fechaCompromiso, w4)
  );
  celda('ID',            `PX-${String(paciente.id || 0).padStart(4, '0')}`, M,             y, w4, r0_h);
  celda('Edad',          paciente.edad ? `${paciente.edad} años` : '',       M + w4 + 3,   y, w4, r0_h);
  celda('Fecha inicio',  fechaInicio,                                         M+(w4+3)*2,   y, w4, r0_h);
  celda('Fecha compromiso', fechaCompromiso,                                  M+(w4+3)*3,   y, w4, r0_h);
  y += r0_h + 2 + GAP;

  // ════════════════════════════════════════════════════════════════════
  //  SECCIÓN 2: ESPECIFICACIONES — ~30mm
  // ════════════════════════════════════════════════════════════════════
  seccion('ESPECIFICACIONES DE LA PRÓTESIS', y, [37, 99, 235]);
  y += 4;

  const w2 = (CW - 3) / 2;
  const row1_h = Math.max(calcH(paciente.tipo_protesis, w2), calcH(paciente.subtipo_protesis, w2));
  celda('Tipo de prótesis', paciente.tipo_protesis    || '', M,      y, w2, row1_h);
  celda('Tipo específico',  paciente.subtipo_protesis || '', M+w2+3, y, w2, row1_h);
  y += row1_h + 2;

  const row2_h = Math.max(calcH(paciente.lado_afectado, w2), calcH(paciente.tiempo_amputacion, w2));
  celda('Lado afectado',    paciente.lado_afectado    || '', M,      y, w2, row2_h);
  celda('Tiempo de amputación', paciente.tiempo_amputacion || '', M+w2+3, y, w2, row2_h);
  y += row2_h + 2;

  const row3_h = calcH(paciente.diagnostico, CW);
  celda('Diagnóstico',      paciente.diagnostico      || '', M, y, CW, row3_h);
  y += row3_h + 2 + GAP;

  // ════════════════════════════════════════════════════════════════════
  //  SECCIÓN 3: MEDIDAS — campo libre
  // ════════════════════════════════════════════════════════════════════
  seccion('MEDIDAS', y, [37, 99, 235]);
  y += 4;

  sf(8, 'normal', [15, 23, 42]);
  const mText = paciente.medidas || '—';
  const mLines = doc.splitTextToSize(mText, CW - 6);
  const mHeight = Math.max(16, 7 + (mLines.length * 4.5));
  bx(M, y, CW, mHeight);
  sf(5, 'bold', [148, 163, 184]);
  doc.text('MEDIDAS DEL PACIENTE', M + 2.5, y + 4.5);
  sf(8, 'normal', mText === '—' ? [203, 213, 225] : [15, 23, 42]);
  doc.text(mLines, M + 2.5, y + 10);
  y += mHeight + 2 + GAP;


  // ════════════════════════════════════════════════════════════════════
  //  SECCIÓN 4: INSTRUCCIONES PARA TALLER EXTERNO — 50mm
  // ════════════════════════════════════════════════════════════════════
  seccion('INSTRUCCIONES PARA PROVEEDOR / TALLER EXTERNO', y, [71, 85, 105]);
  y += 4;

  bx(M, y, CW, 50);
  sf(5, 'bold', [148, 163, 184]);
  doc.text('NOTAS Y ESPECIFICACIONES TÉCNICAS ADICIONALES', M + 2.5, y + 4.5);
  
  if (paciente.notas_taller && paciente.notas_taller.trim() !== '') {
    sf(7.5, 'normal', [30, 41, 59]);
    doc.text(paciente.notas_taller.trim(), M + 3, y + 10, { maxWidth: CW - 6, lineHeightFactor: 1.5 });
  } else {
    // Dibujar líneas para escribir a mano
    for (let i = 10; i < 48; i += 6) {
      hl(M + 2.5, y + i, M + CW - 2.5, [226, 232, 240], 0.3);
    }
  }

  y += 50 + GAP + 2;

  // ════════════════════════════════════════════════════════════════════
  //  SECCIÓN 5: MATERIALES SUGERIDOS / COMPONENTES — 18mm
  // ════════════════════════════════════════════════════════════════════
  const BH = 18;
  bx(M,       y, CW, BH);
  sf(5, 'bold', [148, 163, 184]);
  doc.text('MATERIALES SUGERIDOS / COMPONENTES', M + 2.5, y + 4.5);
  if (paciente.materiales_sugeridos && paciente.materiales_sugeridos.trim() !== '') {
    sf(7.5, 'normal', [30, 41, 59]);
    doc.text(paciente.materiales_sugeridos.trim(), M + 3, y + 11.5, { maxWidth: CW - 6 });
  } else {
    hl(M + 2.5, y + 9,  M + CW - 2.5, [203, 213, 225], 0.3);
    hl(M + 2.5, y + 14, M + CW - 2.5, [203, 213, 225], 0.3);
  }

  y += BH + GAP + 1;

  // ════════════════════════════════════════════════════════════════════
  //  SECCIÓN 6: FIRMA — 10mm
  // ════════════════════════════════════════════════════════════════════
  const sigW = 80;
  const sigX = PW / 2 - sigW / 2;
  hl(sigX, y + 4.5, sigX + sigW, [71, 85, 105], 0.5);
  sf(5.5, 'normal', [100, 116, 139]);
  doc.text('Firma del Técnico / Especialista', PW / 2, y + 8.5, { align: 'center' });

  // ════════════════════════════════════════════════════════════════════
  //  PIE DE PÁGINA — fijo en 288mm
  // ════════════════════════════════════════════════════════════════════
  hl(0, 287, PW, [226, 232, 240], 0.3);
  doc.setFillColor(248, 250, 252);
  doc.rect(0, 287, PW, 10, 'F');
  sf(5.5, 'normal', [148, 163, 184]);
  const hoy = new Date().toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
  doc.text(`Generado: ${hoy}`, M, 292);
  doc.text('Centro Comunitario Palabras de Esperanza  •  ORDEN DE TRABAJO — CONFIDENCIAL', PW / 2, 292, { align: 'center' });
  doc.text(ordenNum, PW - M, 292, { align: 'right' });

  // ════════════════════════════════════════════════════════════════════
  //  GUARDAR
  // ════════════════════════════════════════════════════════════════════
  const fileName = `OrdenTrabajo_${(paciente.nombre_completo || 'Paciente').replace(/\s+/g, '_')}_${ordenNum}.pdf`;
  doc.save(fileName);
}
