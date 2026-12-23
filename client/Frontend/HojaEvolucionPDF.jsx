import { jsPDF } from 'jspdf';

// ─── Paleta corporativa ───────────────────────────────────────────────────────
const C = {
  primary:   [43,  122, 140],  // #2B7A8C
  accent:    [74,  173, 160],  // #4AADA0
  dark:      [31,  45,  61],   // #1F2D3D
  light:     [148, 163, 184],
  ultraLight:[244, 246, 249],  // #F4F6F9
  white:     [255, 255, 255],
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

function sectionHeader(doc, text, x, y, PW, bgColor) {
  fillRect(doc, 0, y, PW, 7, bgColor);
  setF(doc, 9, 'bold', C.white);
  doc.text(text, x, y + 4.8);
  return y + 12;
}

function calcDataCardH(doc, value, w, vSize = 9) {
  const lines = doc.splitTextToSize(String(value || '—'), w - 6);
  return Math.max(14, 8 + (lines.length * (vSize * 0.45)));
}

function dataCard(doc, label, value, x, y, w, vSize = 9, fixedH = null) {
  setF(doc, vSize, 'bold', C.dark);
  const lines = doc.splitTextToSize(String(value || '—'), w - 6);
  const h = fixedH || Math.max(14, 8 + (lines.length * (vSize * 0.45)));
  fillRect(doc, x, y, w, h, C.ultraLight, 2);
  setF(doc, 6, 'bold', C.light);
  doc.text(label.toUpperCase(), x + 3, y + 5);
  setF(doc, vSize, 'bold', C.dark);
  doc.text(lines, x + 3, y + 10.5);
  return h;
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

export async function generarHojaEvolucionPDF(paciente, includeDigital = true) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const PW = 210;
  const ML = 14; 
  const MR = 14; 
  const CW = PW - ML - MR; 

  // ── ENCABEZADO ──────────────────────────────────────────────────────────────
  fillRect(doc, 0, 0, PW, 35, C.primary);
  fillRect(doc, 0, 31, PW, 4,  C.accent);

  const logoBase64 = await loadImageAsBase64('/protesis/CC-Palabras-de-Esperanza-Logo-removebg-preview.png');
  if (logoBase64) {
    doc.addImage(logoBase64, 'PNG', ML, 3, 24, 24);
  } else {
    doc.setFillColor(...C.white);
    doc.circle(ML + 12, 15, 10, 'F');
    setF(doc, 9, 'bold', C.primary);
    doc.text('PE', ML + 12, 18.5, { align: 'center' });
  }

  const txtX = ML + 28;
  setF(doc, 11.5, 'bold', C.white);
  doc.text('Centro Comunitario Palabras de Esperanza', txtX, 14);
  setF(doc, 8, 'normal', [180, 230, 225]);
  doc.text('Hoja de Evolución Clínica y Fisioterapia', txtX, 21);

  fillRect(doc, 148, 6, 50, 18, [29, 95, 110], 2);
  setF(doc, 6, 'bold', [180, 230, 225]);
  doc.text('ID PACIENTE', 173, 12, { align: 'center' });
  setF(doc, 9, 'bold', C.white);
  doc.text(`PX-${String(paciente.id || 0).padStart(4,'0')}`, 173, 18, { align: 'center' });

  let y = 42;

  // ── DATOS DEL PACIENTE ──────────────────────────────────────────────────────
  y = sectionHeader(doc, 'INFORMACIÓN GENERAL', ML, y, PW, C.primary);
  
  const c2 = (CW - 3) / 2;

  const h1 = dataCard(doc, 'Nombre Completo', paciente.nombre_completo || '—', ML, y, CW, 11);
  y += h1 + 4;

  const c4 = (CW - 9) / 4;
  const row2_h = Math.max(
    calcDataCardH(doc, `${paciente.edad || '—'} años`, c4),
    calcDataCardH(doc, paciente.tipo_protesis || '—', c4),
    calcDataCardH(doc, paciente.lado_afectado || '—', c4),
    calcDataCardH(doc, paciente.tiempo_amputacion || '—', c4)
  );
  dataCard(doc, 'Edad', `${paciente.edad || '—'} años`, ML, y, c4, 9, row2_h);
  dataCard(doc, 'Tipo de Prótesis', paciente.tipo_protesis || '—', ML + c4 + 3, y, c4, 9, row2_h);
  dataCard(doc, 'Lado Afectado', paciente.lado_afectado || '—', ML + (c4+3)*2, y, c4, 9, row2_h);
  dataCard(doc, 'Tiempo Amputación', paciente.tiempo_amputacion || '—', ML + (c4+3)*3, y, c4, 9, row2_h);
  y += row2_h + 4;

  const row3_h = Math.max(
    calcDataCardH(doc, paciente.diagnostico || '—', c2),
    calcDataCardH(doc, paciente.comorbilidades || 'Ninguna registrada', c2)
  );
  dataCard(doc, 'Diagnóstico', paciente.diagnostico || '—', ML, y, c2, 9, row3_h);
  dataCard(doc, 'Comorbilidades', paciente.comorbilidades || 'Ninguna registrada', ML + c2 + 3, y, c2, 9, row3_h);
  y += row3_h + 6;

  // ── TABLA DE EVOLUCIÓN ──────────────────────────────────────────────────────
  y = sectionHeader(doc, 'REGISTRO DE EVOLUCIÓN Y AJUSTES', ML, y, PW, C.accent);

  // Encabezados de tabla
  const headerHeight = 8;
  const drawTableHeader = (curY) => {
    fillRect(doc, ML, curY, CW, headerHeight, C.ultraLight);
    setF(doc, 7, 'bold', C.dark);
    doc.text('FECHA', ML + 2, curY + 5);
    doc.text('NOTAS DE EVOLUCIÓN / AJUSTES DE SOCKET / ALINEACIÓN', ML + 25, curY + 5);
    doc.text('FIRMA / INICIALES', PW - MR - 28, curY + 5);
    doc.setDrawColor(...C.border);
    doc.setLineWidth(0.3);
    doc.rect(ML, curY, CW, headerHeight, 'S');
  };

  drawTableHeader(y);
  y += headerHeight;

  // Cargar evoluciones reales o vacío según parámetro
  const evoluciones = (includeDigital && paciente.evoluciones && Array.isArray(paciente.evoluciones))
    ? paciente.evoluciones
    : [];

  const drawRow = (dateVal, notesVal, signVal, isBlank = false) => {
    let dateLines = [];
    let notesLines = [];
    let signLines = [];
    let rowH = 15;

    if (!isBlank) {
      dateLines = doc.splitTextToSize(String(dateVal || ''), 18);
      notesLines = doc.splitTextToSize(String(notesVal || ''), CW - 54 - 4);
      signLines = doc.splitTextToSize(String(signVal || ''), 28);
      const maxTextLines = Math.max(dateLines.length, notesLines.length, signLines.length);
      rowH = Math.max(15, 6 + maxTextLines * 4.5);
    }

    if (y + rowH > 280) {
      doc.addPage();
      // Encabezado minimalista en la segunda página
      fillRect(doc, 0, 0, PW, 22, C.primary);
      fillRect(doc, 0, 20, PW, 2, C.accent);
      setF(doc, 10, 'bold', C.white);
      doc.text('Hoja de Evolución Clínica y Fisioterapia - Continuación', ML, 11);
      
      setF(doc, 7, 'bold', [180, 230, 225]);
      doc.text(`PX-${String(paciente.id || 0).padStart(4,'0')}`, PW - MR, 11, { align: 'right' });

      y = 30;
      drawTableHeader(y);
      y += headerHeight;
    }

    doc.setDrawColor(...C.border);
    doc.setLineWidth(0.3);

    if (!isBlank) {
      setF(doc, 8, 'normal', C.dark);
      doc.text(dateLines, ML + 2, y + 5.5);
      doc.text(notesLines, ML + 24, y + 5.5);
      doc.text(signLines, PW - MR - 30, y + 5.5);
    }

    // Bordes y separadores de columnas
    doc.line(ML, y, ML, y + rowH);
    doc.line(ML + 22, y, ML + 22, y + rowH);
    doc.line(PW - MR - 32, y, PW - MR - 32, y + rowH);
    doc.line(PW - MR, y, PW - MR, y + rowH);
    doc.line(ML, y + rowH, PW - MR, y + rowH);

    y += rowH;
  };

  // Dibujar evoluciones digitales
  evoluciones.forEach(entry => {
    drawRow(entry.fecha, entry.notas, entry.firma, false);
  });

  // Completar con filas vacías
  const remainingRows = Math.max(0, 11 - evoluciones.length);
  for (let i = 0; i < remainingRows; i++) {
    if (y + 15 > 280) break;
    drawRow('', '', '', true);
  }

  doc.save(`Hoja_Evolucion_${paciente.nombre_completo.replace(/\s+/g, '_')}.pdf`);
}
