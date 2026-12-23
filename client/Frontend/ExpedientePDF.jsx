import { jsPDF } from 'jspdf';

// ─── Paleta corporativa ───────────────────────────────────────────────────────
const C = {
  primary:   [43,  122, 140],  // #2B7A8C
  accent:    [74,  173, 160],  // #4AADA0
  dark:      [31,  45,  61],   // #1F2D3D
  mid:       [74,  96,  119],  // text medium
  light:     [148, 163, 184],
  ultraLight:[244, 246, 249],  // #F4F6F9
  white:     [255, 255, 255],
  success:   [42,  138, 108],
  border:    [221, 227, 234],
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
const setF = (doc, size, style = 'normal', color = C.dark) => {
  doc.setFontSize(size);
  doc.setFont('helvetica', style);
  doc.setTextColor(...color);
};
const fillRect = (doc, x, y, w, h, color, r = 0) => {
  doc.setFillColor(...color);
  r > 0 ? doc.roundedRect(x, y, w, h, r, r, 'F')
         : doc.rect(x, y, w, h, 'F');
};
const drawLine = (doc, x1, y1, x2, y2, color = C.border, lw = 0.3) => {
  doc.setDrawColor(...color);
  doc.setLineWidth(lw);
  doc.line(x1, y1, x2, y2);
};

// ─── Sección de texto con altura dinámica ────────────────────────────────────
// Devuelve la altura real del bloque dibujado
function textBlock(doc, labelTxt, bodyTxt, x, y, w, bgColor = C.ultraLight) {
  const PAD = 4;
  const LABEL_H = 8;  // espacio para el label
  const LINE_H  = 4.5; // altura por línea en mm (font 8.5)

  setF(doc, 8.5, 'normal', C.dark);
  const lines   = doc.splitTextToSize(bodyTxt || 'Sin información registrada.', w - PAD * 2);
  const bodyH   = lines.length * LINE_H;
  const totalH  = LABEL_H + bodyH + PAD * 2;

  fillRect(doc, x, y, w, totalH, bgColor, 3);

  setF(doc, 6.5, 'bold', C.light);
  doc.text(labelTxt.toUpperCase(), x + PAD, y + PAD + 4.5);

  setF(doc, 8.5, 'normal', C.dark);
  doc.text(lines, x + PAD, y + PAD + LABEL_H + 2);

  return totalH;
}

// ─── Tarjeta de dato simple (label + valor en caja) ──────────────────────────
function dataCard(doc, labelTxt, valueTxt, x, y, w, h = 18) {
  fillRect(doc, x, y, w, h, C.ultraLight, 3);
  setF(doc, 6.5, 'bold', C.light);
  doc.text(labelTxt.toUpperCase(), x + 4, y + 6.5);
  setF(doc, 9.5, 'bold', C.dark);
  // Truncar si el valor es muy largo para que no desborde
  const maxW   = w - 8;
  const txt    = doc.splitTextToSize(valueTxt || '—', maxW);
  doc.text(txt[0], x + 4, y + 13.5);
}

// ─── Sección de encabezado dentro del contenido ──────────────────────────────
function sectionHeader(doc, text, x, y, PW, color = C.primary) {
  // Usar solo caracteres ASCII compatibles con Helvetica en jsPDF
  setF(doc, 7.5, 'bold', color);
  doc.text(text, x + 5, y);
  // Pequeño indicador de color a la izquierda
  doc.setFillColor(...color);
  doc.rect(x, y - 4.5, 2.5, 6, 'F');
  drawLine(doc, x, y + 2, PW - x, y + 2, color, 0.4);
  return y + 9;
}


// ─── Carga una imagen como base64 para incrustarla en jsPDF ──────────────────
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

export async function generarExpedientePDF(paciente) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const PW = 210;
  const ML = 14; // margen izquierdo
  const MR = 14; // margen derecho
  const CW = PW - ML - MR; // ancho del contenido

  // ── ENCABEZADO ──────────────────────────────────────────────────────────────
  fillRect(doc, 0, 0, PW, 44, C.primary);
  fillRect(doc, 0, 40, PW, 4,  C.accent);

  // Logo de Palabras de Esperanza
  const logoBase64 = await loadImageAsBase64('/protesis/CC-Palabras-de-Esperanza-Logo-removebg-preview.png');
  if (logoBase64) {
    // Logo centrado verticalmente en la banda de 44mm, ancho 28mm
    const logoW = 28;
    const logoH = 28;
    const logoX = ML;
    const logoY = (44 - logoH) / 2;
    doc.addImage(logoBase64, 'PNG', logoX, logoY, logoW, logoH);
  } else {
    // Fallback: círculo con iniciales
    doc.setFillColor(...C.white);
    doc.circle(ML + 13, 22, 10, 'F');
    setF(doc, 9, 'bold', C.primary);
    doc.text('PE', ML + 13, 25.5, { align: 'center' });
  }

  // Nombre institución — desplazado a la derecha del logo
  const txtX = ML + 32;
  setF(doc, 13, 'bold', C.white);
  doc.text('Centro Comunitario  Palabras de Esperanza', txtX, 18);
  setF(doc, 7.5, 'normal', [180, 230, 225]);
  doc.text('Sistema de Control y Seguimiento de Prótesis', txtX, 26);

  // Badge de expediente (esquina derecha)
  fillRect(doc, 148, 8, 50, 24, [29, 95, 110], 3);
  setF(doc, 6, 'bold', [180, 230, 225]);
  doc.text('EXPEDIENTE CLINICO', 173, 16, { align: 'center' });
  setF(doc, 9, 'bold', C.white);
  const idStr = `#EXP-${paciente.id?.toString().padStart(5, '0') || '00000'}`;
  doc.text(idStr, 173, 24, { align: 'center' });

  let y = 52;

  // ── BANNER ENTREGADO ────────────────────────────────────────────────────────
  fillRect(doc, ML, y, CW, 10, [209, 250, 229], 3);
  doc.setDrawColor(...C.success);
  doc.setLineWidth(0.4);
  doc.roundedRect(ML, y, CW, 10, 3, 3, 'S');
  setF(doc, 8, 'bold', C.success);
  doc.text('✓  PRÓTESIS ENTREGADA — CASO CONCLUIDO', PW / 2, y + 6.5, { align: 'center' });
  y += 16;

  // Helper de fecha
  const fmtDate = (d) => {
    if (!d) return '—';
    const isDateOnly = typeof d === 'string' && (d.endsWith('T00:00:00.000Z') || !d.includes('T'));
    const safeStr = isDateOnly ? d.split('T')[0] + 'T12:00:00' : d;
    return new Date(safeStr).toLocaleDateString('es-MX', { day: '2-digit', month: 'long', year: 'numeric' });
  };

  // Helper para calcular altura de bloque de texto antes de renderizar
  const getTextBlockHeight = (bodyTxt, w) => {
    const PAD = 4;
    const LABEL_H = 8;
    const LINE_H  = 4.5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    const lines = doc.splitTextToSize(bodyTxt || 'Sin información registrada.', w - PAD * 2);
    return LABEL_H + (lines.length * LINE_H) + PAD * 2;
  };

  // Helper para renderizar bloque de texto con salto de página inteligente
  const renderTextBlock = (labelTxt, bodyTxt, boxBgColor = C.ultraLight) => {
    const blockH = getTextBlockHeight(bodyTxt, CW);
    if (y + blockH > 260) {
      doc.addPage();
      y = 20;
    }
    const h = textBlock(doc, labelTxt, bodyTxt, ML, y, CW, boxBgColor);
    y += h + 4;
  };

  // ── SECCIÓN: DATOS DEL PACIENTE ─────────────────────────────────────────────
  y = sectionHeader(doc, 'DATOS DEL PACIENTE', ML, y, PW, C.primary);

  const c3 = (CW - 6) / 3; // ancho de cada columna en grilla de 3
  const c2 = (CW - 4) / 2; // ancho de cada columna en grilla de 2

  // Nombre — fila completa
  dataCard(doc, 'Nombre Completo', paciente.nombre_completo || '—', ML, y, CW, 18);
  y += 22;

  // Edad | Género | ID
  dataCard(doc, 'Edad',        `${paciente.edad || '—'} años`,  ML,             y, c3);
  dataCard(doc, 'Género',      paciente.genero || '—',           ML + c3 + 3,   y, c3);
  dataCard(doc, 'ID Paciente', `PX-${String(paciente.id || 0).padStart(4,'0')}`, ML + (c3+3)*2, y, c3);
  y += 22;

  // Fecha | Socioeconómico | Municipio
  dataCard(doc, 'Fecha de Registro', fmtDate(paciente.fecha_registro), ML,           y, c3);
  dataCard(doc, 'Nivel Socioeconómico', paciente.nivel_socioeconomico || '—', ML+c3+3, y, c3);
  dataCard(doc, 'Municipio / Localidad', paciente.municipio || '—',              ML+(c3+3)*2,  y,  c3);
  y += 22;

  // Teléfono | Contacto de Emergencia
  dataCard(doc, 'Teléfono', paciente.telefono || '—', ML, y, c2);
  dataCard(doc, 'Contacto de Emergencia', paciente.contacto_emergencia || '—', ML + c2 + 4, y, c2);
  y += 22;

  // Tutor (solo si es menor de 18 años)
  const esMenor = paciente.edad && Number(paciente.edad) < 18;
  if (esMenor) {
    dataCard(doc, 'Nombre del Tutor / Responsable Legal', paciente.nombre_tutor || '—', ML, y, CW);
    y += 22;
  }

  y += 4; // Pequeño margen para la siguiente sección

  // ── SECCIÓN: INFORMACIÓN CLÍNICA ────────────────────────────────────────────
  y = sectionHeader(doc, 'INFORMACIÓN CLÍNICA', ML, y, PW, C.accent);

  dataCard(doc, 'Tipo de Prótesis', paciente.tipo_protesis || '—',   ML,       y, c2);
  dataCard(doc, 'Subtipo',          paciente.subtipo_protesis || '—', ML+c2+4, y, c2);
  y += 22;
  dataCard(doc, 'Lado Afectado', paciente.lado_afectado || '—', ML, y, CW);
  y += 22;

  // Medidas libres — altura dinámica real con salto inteligente
  if (paciente.medidas && paciente.medidas.trim()) {
    renderTextBlock('Medidas Específicas', paciente.medidas);
  }

  // Diagnóstico — altura dinámica real con salto inteligente
  renderTextBlock('Diagnóstico Clínico', paciente.diagnostico);

  // Comorbilidades — altura dinámica real con salto inteligente
  renderTextBlock('Antecedentes y Comorbilidades', paciente.comorbilidades || 'Ninguna registrada');

  // Zona afectada — altura dinámica real con salto inteligente
  renderTextBlock('Descripción de Zona Afectada', paciente.zona_afectada_directa);

  // ── SECCIÓN: ENTREGA Y CONCLUSIÓN ──────────────────────────────────────────
  if (y > 220) { doc.addPage(); y = 20; }
  y = sectionHeader(doc, 'INFORMACIÓN DE ENTREGA Y CONCLUSIÓN', ML, y, PW, C.success);

  dataCard(doc, 'Fecha de Diseño',  fmtDate(paciente.fecha_diseno),  ML,       y, c2);
  dataCard(doc, 'Fecha de Entrega', fmtDate(paciente.fecha_entrega), ML+c2+4, y, c2);
  y += 22;
  dataCard(doc, 'Materiales Utilizados', paciente.materiales || '—', ML, y, CW);
  y += 22;

  // Observaciones
  {
    const blockH = getTextBlockHeight(paciente.observaciones, CW);
    if (y + blockH > 260) {
      doc.addPage();
      y = 20;
    }
    doc.setDrawColor(...C.success);
    doc.setLineWidth(0.4);
    const h = textBlock(doc, 'Observaciones del Especialista', paciente.observaciones, ML, y, CW, [240, 253, 244]);
    doc.roundedRect(ML, y, CW, h, 3, 3, 'S');
    y += h + 6;
  }

  // ── SECCIÓN: BITÁCORA DE EVOLUCIÓN CLÍNICA ───────────────────────────────────
  const evs = paciente.evoluciones || [];
  if (evs.length > 0) {
    if (y > 210) { doc.addPage(); y = 20; }
    y = sectionHeader(doc, 'HISTORIAL DE EVOLUCIÓN CLÍNICA', ML, y, PW, C.accent);
    
    // Encabezados de tabla de evolución
    fillRect(doc, ML, y, CW, 7, C.ultraLight, 2);
    setF(doc, 7, 'bold', C.primary);
    doc.text('FECHA', ML + 4, y + 5);
    doc.text('NOTAS DE EVOLUCIÓN Y AJUSTES CLÍNICOS', ML + 35, y + 5);
    doc.text('ESPECIALISTA', ML + CW - 40, y + 5);
    y += 8;

    // Dibujar filas de evolución
    evs.forEach((entry) => {
      const entryFecha = fmtDate(entry.fecha);
      const entryNotas = entry.notas || entry.notes || '—';
      const entryFirma = entry.firma || entry.signature || '—';

      // Dividir el texto de notas para soportar múltiples líneas de forma elegante
      setF(doc, 7.5, 'normal', C.dark);
      const noteLines = doc.splitTextToSize(entryNotas, CW - 80);
      const rowH = Math.max(8, noteLines.length * 4.5 + 4);

      if (y + rowH > 265) {
        doc.addPage();
        y = 20;
        // Dibujar encabezados en nueva página
        fillRect(doc, ML, y, CW, 7, C.ultraLight, 2);
        setF(doc, 7, 'bold', C.primary);
        doc.text('FECHA', ML + 4, y + 5);
        doc.text('NOTAS DE EVOLUCIÓN Y AJUSTES CLÍNICOS (CONT.)', ML + 35, y + 5);
        doc.text('ESPECIALISTA', ML + CW - 40, y + 5);
        y += 8;
      }

      // Dibujar línea separadora superior
      drawLine(doc, ML, y, ML + CW, y, C.border, 0.2);

      // Dibujar datos de la fila
      setF(doc, 7.5, 'bold', C.mid);
      doc.text(entryFecha, ML + 4, y + 5);

      setF(doc, 7.5, 'normal', C.dark);
      doc.text(noteLines, ML + 35, y + 5);

      setF(doc, 7.5, 'bold', C.success);
      doc.text(entryFirma, ML + CW - 40, y + 5);

      y += rowH;
    });
    y += 6;
  }

  // ── BLOQUE DE FIRMAS ──────────────────────────────────────────────────────────
  if (y > 235) { doc.addPage(); y = 20; }
  y = Math.max(y, 245); // Forzar que esté en la parte inferior de la página actual
  
  const lineW = 60;
  const x1 = ML + 20;
  const x2 = ML + CW - 20 - lineW;

  drawLine(doc, x1, y, x1 + lineW, y, C.mid, 0.4);
  drawLine(doc, x2, y, x2 + lineW, y, C.mid, 0.4);

  setF(doc, 7.5, 'bold', C.dark);
  doc.text('FIRMA DEL PACIENTE / TUTOR', x1 + lineW / 2, y + 5, { align: 'center' });
  doc.text('FIRMA DEL ESPECIALISTA / PROTESISTA', x2 + lineW / 2, y + 5, { align: 'center' });


  // ── PIE DE PÁGINA ────────────────────────────────────────────────────────────
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    fillRect(doc, 0, 284, PW, 13, C.ultraLight);
    drawLine(doc, 0, 284, PW, 284, C.border, 0.4);
    setF(doc, 7, 'normal', C.light);
    doc.text('Centro Comunitario Palabras de Esperanza  •  Sistema de Control de Prótesis',
             PW / 2, 290, { align: 'center' });
    doc.text(`Página ${i} de ${pages}`, PW - ML, 290, { align: 'right' });
    const now = new Date().toLocaleDateString('es-MX', { day: '2-digit', month: 'long', year: 'numeric' });
    doc.text(`Generado: ${now}`, ML, 290);
  }

  // ── DESCARGAR ────────────────────────────────────────────────────────────────
  const name = `Expediente_${(paciente.nombre_completo || 'Paciente').replace(/\s+/g, '_')}_PX${String(paciente.id || 0).padStart(4,'0')}.pdf`;
  doc.save(name);
}
