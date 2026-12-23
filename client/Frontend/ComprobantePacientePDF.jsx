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

export async function generarComprobantePaciente(paciente) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const PW = 210;
  const ML = 14; 
  const MR = 14; 
  const CW = PW - ML - MR; 

  const fechaReg = paciente.fecha_registro
    ? new Date((typeof paciente.fecha_registro === 'string' && (paciente.fecha_registro.endsWith('T00:00:00.000Z') || !paciente.fecha_registro.includes('T'))) ? paciente.fecha_registro.split('T')[0] + 'T12:00:00' : paciente.fecha_registro).toLocaleDateString('es-MX', {
        day: '2-digit', month: 'long', year: 'numeric',
      })
    : new Date().toLocaleDateString('es-MX', { day: '2-digit', month: 'long', year: 'numeric' });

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
  doc.text('Constancia de Ingreso y Registro de Paciente', txtX, 21);

  fillRect(doc, 148, 6, 50, 18, [29, 95, 110], 2);
  setF(doc, 6, 'bold', [180, 230, 225]);
  doc.text('NÚMERO DE EXPEDIENTE', 173, 12, { align: 'center' });
  setF(doc, 9, 'bold', C.white);
  doc.text(`PX-${String(paciente.id || 0).padStart(4,'0')}`, 173, 18, { align: 'center' });

  let y = 50;
  
  setF(doc, 12, 'bold', C.primary);
  doc.text('CONSTANCIA DE INGRESO', PW/2, y, { align: 'center' });
  y += 15;

  setF(doc, 10, 'normal', C.dark);
  const parrafo = `Por medio del presente documento, el Centro Comunitario Palabras de Esperanza hace constar que el paciente cuyos datos se detallan a continuación ha sido debidamente ingresado a nuestro sistema para dar inicio o continuidad a su proceso de atención y rehabilitación prostética, con fecha de registro oficial el ${fechaReg}.`;
  
  const lineas = doc.splitTextToSize(parrafo, CW);
  doc.text(lineas, ML, y);
  y += (lineas.length * 6) + 15;

  // ── DATOS DEL PACIENTE ──────────────────────────────────────────────────────
  y = sectionHeader(doc, 'DATOS PERSONALES Y DE CONTACTO', ML, y, PW, C.primary);
  
  const c2 = (CW - 3) / 2;
  const c3 = (CW - 6) / 3;

  const h1 = dataCard(doc, 'Nombre Completo', paciente.nombre_completo || '—', ML, y, CW, 11);
  y += h1 + 4;

  const row2_h = Math.max(
    calcDataCardH(doc, `${paciente.edad || '—'} años`, c3),
    calcDataCardH(doc, paciente.genero || '—', c3),
    calcDataCardH(doc, paciente.telefono || '—', c3)
  );
  dataCard(doc, 'Edad', `${paciente.edad || '—'} años`, ML, y, c3, 9, row2_h);
  dataCard(doc, 'Género', paciente.genero || '—', ML + c3 + 3, y, c3, 9, row2_h);
  dataCard(doc, 'Teléfono', paciente.telefono || '—', ML + (c3+3)*2, y, c3, 9, row2_h);
  y += row2_h + 4;

  const row3_h = Math.max(
    calcDataCardH(doc, paciente.municipio || '—', c2),
    calcDataCardH(doc, paciente.nombre_tutor || '—', c2)
  );
  dataCard(doc, 'Municipio', paciente.municipio || '—', ML, y, c2, 9, row3_h);
  dataCard(doc, 'Tutor', paciente.nombre_tutor || '—', ML + c2 + 3, y, c2, 9, row3_h);
  y += row3_h + 11;

  // ── DATOS DE LA PRÓTESIS ────────────────────────────────────────────────────
  y = sectionHeader(doc, 'INFORMACIÓN DEL PROCEDIMIENTO', ML, y, PW, C.accent);

  const row4_h = Math.max(
    calcDataCardH(doc, paciente.tipo_protesis || '—', c3),
    calcDataCardH(doc, paciente.subtipo_protesis || '—', c3),
    calcDataCardH(doc, paciente.lado_afectado || '—', c3)
  );
  dataCard(doc, 'Tipo de Prótesis', paciente.tipo_protesis || '—', ML, y, c3, 9, row4_h);
  dataCard(doc, 'Subtipo', paciente.subtipo_protesis || '—', ML + c3 + 3, y, c3, 9, row4_h);
  dataCard(doc, 'Lado Afectado', paciente.lado_afectado || '—', ML + (c3+3)*2, y, c3, 9, row4_h);
  y += row4_h + 4;

  const row5_h = calcDataCardH(doc, paciente.tiempo_amputacion || '—', CW);
  dataCard(doc, 'Tiempo de Amputación', paciente.tiempo_amputacion || '—', ML, y, CW, 9, row5_h);
  y += row5_h + 21;


  // ── FIRMAS ──────────────────────────────────────────────────────────────────
  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.5);
  doc.line(ML + 10, y, ML + 80, y);
  doc.line(PW - MR - 80, y, PW - MR - 10, y);
  
  setF(doc, 8, 'bold', C.dark);
  doc.text('Firma del Paciente / Tutor', ML + 45, y + 5, { align: 'center' });
  doc.text('Firma de Trabajo Social', PW - MR - 45, y + 5, { align: 'center' });

  y += 20;
  setF(doc, 7, 'normal', C.light);
  doc.text('Este documento es un comprobante interno y no tiene validez legal o médica fuera de la institución.', PW/2, 280, { align: 'center' });


  doc.save(`Constancia_Ingreso_${paciente.nombre_completo.replace(/\s+/g, '_')}.pdf`);
}
