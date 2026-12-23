import { jsPDF } from 'jspdf';

// ─── Paleta ───────────────────────────────────────────────────────────────────
const C = {
  primary:    [15,  118, 110],
  dark:       [30,  41,  59],
  mid:        [71,  85,  105],
  light:      [148, 163, 184],
  border:     [203, 213, 225],
  bg:         [248, 250, 252],
  white:      [255, 255, 255],
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
const sf = (doc, size, style = 'normal', color = C.dark) => {
  doc.setFontSize(size);
  doc.setFont('helvetica', style);
  doc.setTextColor(...color);
};

const hline = (doc, x1, y, x2, color = C.border, lw = 0.3) => {
  doc.setDrawColor(...color);
  doc.setLineWidth(lw);
  doc.line(x1, y, x2, y);
};

// Campo: etiqueta pequeña arriba + valor abajo, dentro de una celda
function celda(doc, etiqueta, valor, x, y, w, h = 16) {
  // fondo
  doc.setFillColor(...C.bg);
  doc.roundedRect(x, y, w, h, 2, 2, 'F');
  // borde
  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.3);
  doc.roundedRect(x, y, w, h, 2, 2, 'S');
  // etiqueta
  sf(doc, 6, 'bold', C.light);
  doc.text(etiqueta.toUpperCase(), x + 3.5, y + 5.5);
  // valor
  sf(doc, 9, 'bold', valor ? C.dark : C.light);
  const maxW = w - 7;
  const texto = valor || '—';
  const lineas = doc.splitTextToSize(texto, maxW);
  doc.text(lineas[0], x + 3.5, y + 12);
}

// Línea para escribir a mano (etiqueta + raya)
function lineaEscritura(doc, etiqueta, x, y, w) {
  sf(doc, 7.5, 'bold', C.mid);
  doc.text(etiqueta, x, y);
  const tx = x + doc.getTextWidth(etiqueta) + 2;
  hline(doc, tx, y + 0.5, x + w, C.border, 0.35);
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

// ─── Generador principal ──────────────────────────────────────────────────────
export async function generarFichaInicialPDF(paciente) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const PW = 210;
  const M  = 13;
  const CW = PW - M * 2; // content width = 184 mm

  // ══════════════════════════════════════════════════════════════════
  //  ENCABEZADO  (altura total: 30 mm)
  // ══════════════════════════════════════════════════════════════════
  doc.setFillColor(...C.primary);
  doc.rect(0, 0, PW, 28, 'F');
  // franja de acento
  doc.setFillColor(13, 148, 136);
  doc.rect(0, 26, PW, 2, 'F');

  // Círculo logo o imagen del logo institucional
  const logoBase64 = await loadImageAsBase64('/protesis/CC-Palabras-de-Esperanza-Logo-removebg-preview.png');
  if (logoBase64) {
    doc.addImage(logoBase64, 'PNG', M, 3, 22, 22);
  } else {
    doc.setFillColor(...C.white);
    doc.circle(M + 11, 14, 9, 'F');
    sf(doc, 8, 'bold', C.primary);
    doc.text('PE', M + 11, 16.5, { align: 'center' });
  }

  // Títulos
  sf(doc, 12, 'bold', C.white);
  doc.text('Centro Comunitario  Palabras de Esperanza', M + 24, 12);
  sf(doc, 7.5, 'normal', [167, 243, 208]);
  doc.text('Sistema de Control de Diseño y Entrega de Prótesis', M + 24, 20);

  // ID en esquina derecha
  sf(doc, 6.5, 'bold', [167, 243, 208]);
  doc.text('FICHA INICIAL', PW - M, 10, { align: 'right' });
  sf(doc, 11, 'bold', C.white);
  doc.text(`#PX-${String(paciente.id || 0).padStart(4, '0')}`, PW - M, 20, { align: 'right' });

  let y = 36;

  // ══════════════════════════════════════════════════════════════════
  //  SECCIÓN 1 — DATOS DEL PACIENTE
  // ══════════════════════════════════════════════════════════════════
  sf(doc, 7, 'bold', C.primary);
  doc.text('DATOS DEL PACIENTE', M, y);
  hline(doc, M, y + 2, PW - M, C.primary, 0.5);
  y += 6;

  // Fila 1: Nombre (ancho completo) h=16
  celda(doc, 'Nombre completo', paciente.nombre_completo || '', M, y, CW, 16);
  y += 19;

  // Fila 2: Edad | Género | Fecha de inicio
  const fechaInicio = paciente.fecha_registro
    ? new Date((typeof paciente.fecha_registro === 'string' && (paciente.fecha_registro.endsWith('T00:00:00.000Z') || !paciente.fecha_registro.includes('T'))) ? paciente.fecha_registro.split('T')[0] + 'T12:00:00' : paciente.fecha_registro).toLocaleDateString('es-MX', { day: '2-digit', month: 'long', year: 'numeric' })
    : '';
  const w3 = (CW - 6) / 3;
  celda(doc, 'Edad',           paciente.edad ? `${paciente.edad} años` : '', M,               y, w3);
  celda(doc, 'Género',         paciente.genero || '',                           M + w3 + 3,   y, w3);
  celda(doc, 'Fecha de inicio',fechaInicio,                                     M + (w3+3)*2, y, w3);
  y += 19;

  // Fila 3: Tipo | Subtipo | Lado
  celda(doc, 'Tipo de prótesis', paciente.tipo_protesis    || '', M,               y, w3);
  celda(doc, 'Subtipo',          paciente.subtipo_protesis || '', M + w3 + 3,      y, w3);
  celda(doc, 'Lado afectado',    paciente.lado_afectado    || '', M + (w3+3)*2,    y, w3);
  y += 22;

  // ══════════════════════════════════════════════════════════════════
  //  SECCIÓN 2 — MEDIDAS
  // ══════════════════════════════════════════════════════════════════
  sf(doc, 7, 'bold', C.primary);
  doc.text('MEDIDAS', M, y);
  hline(doc, M, y + 2, PW - M, C.primary, 0.5);
  y += 6;

  celda(doc, 'Medidas', String(paciente.medidas || '—'), M, y, CW, 14);
  y += 19;

  // ══════════════════════════════════════════════════════════════════
  //  SECCIÓN 3 — DIAGNÓSTICO  (texto, max 2 líneas visibles)
  // ══════════════════════════════════════════════════════════════════
  sf(doc, 7, 'bold', C.primary);
  doc.text('DIAGNÓSTICO', M, y);
  hline(doc, M, y + 2, PW - M, C.primary, 0.5);
  y += 6;

  const dxLineas = doc.splitTextToSize(paciente.diagnostico || '—', CW - 7);
  const dxH = Math.min(20, Math.max(14, dxLineas.length * 5 + 6));
  doc.setFillColor(...C.bg);
  doc.roundedRect(M, y, CW, dxH, 2, 2, 'F');
  doc.setDrawColor(...C.border); doc.setLineWidth(0.3);
  doc.roundedRect(M, y, CW, dxH, 2, 2, 'S');
  sf(doc, 9, 'normal', C.dark);
  doc.text(dxLineas.slice(0, 2), M + 3.5, y + 7);
  y += dxH + 6;

  // ══════════════════════════════════════════════════════════════════
  //  SECCIÓN 4 — OBSERVACIONES INICIALES
  // ══════════════════════════════════════════════════════════════════
  sf(doc, 7, 'bold', C.primary);
  doc.text('OBSERVACIONES INICIALES', M, y);
  hline(doc, M, y + 2, PW - M, C.primary, 0.5);
  y += 7;

  // 3 líneas para escribir a mano
  for (let i = 0; i < 3; i++) {
    hline(doc, M, y + i * 9, PW - M, C.border, 0.35);
  }
  y += 32;

  // ══════════════════════════════════════════════════════════════════
  //  SECCIÓN 5 — SEGUIMIENTO (2 campos: próxima cita + responsable)
  // ══════════════════════════════════════════════════════════════════
  sf(doc, 7, 'bold', C.primary);
  doc.text('SEGUIMIENTO', M, y);
  hline(doc, M, y + 2, PW - M, C.primary, 0.5);
  y += 8;

  const wH = (CW - 4) / 2;
  lineaEscritura(doc, 'Próxima cita:', M, y, wH);
  lineaEscritura(doc, 'Responsable:', M + wH + 4, y, wH);
  y += 14;

  // ══════════════════════════════════════════════════════════════════
  //  SECCIÓN 6 — FIRMAS
  // ══════════════════════════════════════════════════════════════════
  sf(doc, 7, 'bold', C.primary);
  doc.text('FIRMAS', M, y);
  hline(doc, M, y + 2, PW - M, C.primary, 0.5);
  y += 14;

  const fw = (CW - 10) / 3;
  ['Técnico / Especialista', 'Responsable del Área', 'Paciente / Tutor'].forEach((lbl, i) => {
    const fx = M + i * (fw + 5);
    hline(doc, fx, y, fx + fw, C.mid, 0.5);
    sf(doc, 6.5, 'normal', C.mid);
    doc.text(lbl, fx + fw / 2, y + 5, { align: 'center' });
  });

  // ══════════════════════════════════════════════════════════════════
  //  PIE DE PÁGINA
  // ══════════════════════════════════════════════════════════════════
  hline(doc, M, 285, PW - M, C.border, 0.3);
  sf(doc, 6, 'normal', C.light);
  const hoy = new Date().toLocaleDateString('es-MX', { day: '2-digit', month: 'long', year: 'numeric' });
  doc.text(`Impreso: ${hoy}`, M, 290);
  doc.text('Centro Comunitario Palabras de Esperanza  •  FICHA INICIAL — USO INTERNO', PW / 2, 290, { align: 'center' });
  doc.text(`PX-${String(paciente.id || 0).padStart(4,'0')}`, PW - M, 290, { align: 'right' });

  // ══════════════════════════════════════════════════════════════════
  //  GUARDAR
  // ══════════════════════════════════════════════════════════════════
  const fileName = `FichaInicial_${(paciente.nombre_completo || 'Paciente').replace(/\s+/g, '_')}_PX${String(paciente.id || 0).padStart(4, '0')}.pdf`;
  doc.save(fileName);
}
