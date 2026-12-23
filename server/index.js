const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const pool = require('./db');
const { ensureSchema } = require('./utils/dbInit');
const { esAdminProtesis } = require('./utils/roles');
require('dotenv').config();

const { GoogleGenAI } = require('@google/genai');

const app = express();
const apiRouter = express.Router();
const port = process.env.PORT || 5000;

// Inicializar IA
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || 'dummy' });

// Middlewares globales
app.use(cors({
  origin: true,
  credentials: true
}));
app.use(cookieParser());
app.use(express.json({ limit: '18mb' }));

// Middleware de verificación de SSO JWT
const verificarTokenMaestro = (req, res, next) => {
  const token = req.cookies?.auth_token;
  if (!token) {
    return res.status(401).json({ error: 'Acceso denegado. No se encontró una sesión activa.' });
  }
  if (!process.env.JWT_SECRET) {
    console.error('❌ JWT_SECRET no configurado en el entorno del servidor.');
    return res.status(500).json({ error: 'Configuración de autenticación incompleta en el servidor.' });
  }
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.usuario = payload;
    req.sesionKey = createHash('sha256').update(token).digest('hex');
    next();
  } catch (error) {
    console.error('Error al verificar el token maestro en Prótesis:', error.message);
    return res.status(401).json({ error: 'Sesión inválida o expirada.' });
  }
};

const handlerUsuarioActivo = (req, res) => {
  res.json({
    success: true,
    user: {
      id: req.usuario.id_usuario ?? req.usuario.id ?? null,
      nombre: req.usuario.nombre || req.usuario.nombre_usuario || 'Usuario',
      usuario: req.usuario.usuario || req.usuario.nombre_usuario || req.usuario.correo || 'usuario',
      correo: req.usuario.correo || null,
      rol: req.usuario.rol || null,
      es_admin: esAdminProtesis(req.usuario.rol)
    }
  });
};

// Endpoint de prueba / status (público)
apiRouter.get('/status', (req, res) => {
  res.json({ success: true, message: 'API del Sistema de Prótesis funcionando correctamente.' });
});

// Endpoint de logout (público)
apiRouter.post('/logout', (req, res) => {
  res.clearCookie('auth_token', {
    httpOnly: true,
    secure: false,
    sameSite: 'lax',
    path: '/'
  });
  res.json({ success: true, message: 'Sesión cerrada exitosamente.' });
});

// Endpoint de estado de sesión (centralizado)
apiRouter.get('/usuario-activo', verificarTokenMaestro, handlerUsuarioActivo);

// Auto-login exclusivo para desarrollo local (bloqueado en producción)
apiRouter.get('/auto-login', async (req, res) => {
  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || req.hostname || '')
    .split(',')[0]
    .trim()
    .split(':')[0]
    .toLowerCase();
  const remoteAddr = String(req.socket?.remoteAddress || '');
  const esIpLocal =
    remoteAddr === '127.0.0.1' ||
    remoteAddr === '::1' ||
    remoteAddr === '::ffff:127.0.0.1';
  const esHostLocal = rawHost === 'localhost' || rawHost === '127.0.0.1';

  if (process.env.NODE_ENV === 'production' || !esHostLocal || !esIpLocal) {
    console.warn(`🚫 Intento bloqueado de /auto-login desde host="${rawHost}" ip="${remoteAddr}"`);
    return res.redirect('/');
  }

  if (!process.env.JWT_SECRET) {
    return res.status(500).send('Falta configurar JWT_SECRET en server/.env');
  }

  let user = null;
  try {
    const publicRes = await pool.query(
      `SELECT id_usuario, nombre_usuario AS nombre, nombre_usuario AS usuario, correo, rol
       FROM public.usuarios
       WHERE activo = true
         AND (rol ILIKE '%protesis%' OR rol ~* '(^|,)\s*(administrador|admin|superadmin)\s*(,|$)')
       ORDER BY id_usuario ASC LIMIT 1`
    );
    if (publicRes.rows.length > 0) {
      user = publicRes.rows[0];
    }
  } catch {
    // Fallback a protesis.usuarios si aún no hay permisos en public.usuarios
  }

  if (!user) {
    try {
      const result = await pool.query(
        `SELECT id_usuario, usuario, nombre, rol
         FROM protesis.usuarios
         ORDER BY id_usuario ASC LIMIT 1`
      );
      if (result.rows.length > 0) {
        user = result.rows[0];
      }
    } catch (dbErr) {
      console.warn('⚠️ No se pudo consultar protesis.usuarios para auto-login:', dbErr.message);
    }
  }

  if (!user) {
    user = {
      id_usuario: 1,
      nombre: 'Admin Prótesis',
      usuario: 'admin_protesis',
      correo: null,
      rol: 'administrador'
    };
  }

  const token = jwt.sign(
    {
      id_usuario: user.id_usuario,
      nombre: user.nombre || user.usuario || 'Admin Prótesis',
      usuario: user.usuario || 'admin_protesis',
      correo: user.correo || null,
      rol: user.rol || 'administrador'
    },
    process.env.JWT_SECRET,
    { expiresIn: '8h' }
  );

  res.cookie('auth_token', token, {
    httpOnly: true,
    secure: false,
    sameSite: 'lax',
    path: '/',
    maxAge: 8 * 60 * 60 * 1000
  });

  console.log(`🛠️ Auto-login local exitoso: ${user.nombre || user.usuario} (${user.rol})`);
  res.redirect('/protesis/');
});

// Aplicar protección a partir de aquí únicamente sobre apiRouter
apiRouter.use(verificarTokenMaestro);

// Rutas API protegidas
apiRouter.use('/pacientes', require('./routes/pacientes'));
apiRouter.use('/pacientes', require('./routes/fotos'));
apiRouter.use('/reportes', require('./routes/reportes'));
apiRouter.use('/colaboradores', require('./routes/colaboradores'));
apiRouter.use('/usuarios', require('./routes/colaboradores'));

// Endpoint de AI Chat
apiRouter.post('/chat', async (req, res) => {
  try {
    const { message } = req.body;
    console.log('🤖 Petición de chat recibida:', message);

    if (!process.env.GEMINI_API_KEY) {
      return res.json({
        success: true,
        reply: "⚠️ **Aviso de Sistema:** No se ha configurado la clave de acceso de IA (GEMINI_API_KEY) en el servidor. Por favor, añádela al archivo `.env` para activar mis respuestas completas."
      });
    }

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: message,
      config: {
        systemInstruction: `Eres un asistente virtual experto en soporte técnico del Sistema de Prótesis del Centro Comunitario Palabras de Esperanza (Módulo 4 del sistema integral del centro). Tu rol es ayudar al personal médico y administrativo a utilizar el sistema de manera eficiente.

DESCRIPCIÓN GENERAL DEL SISTEMA:
El sistema permite gestionar el ciclo completo de pacientes que reciben prótesis, desde el registro inicial hasta la entrega final.

SECCIONES PRINCIPALES:
1. Panel Principal (Dashboard): Muestra estadísticas generales — total de pacientes, entregados, en proceso, registros del mes, tiempo promedio de entrega, distribución por tipo de prótesis. También lista los pacientes recientes con acceso rápido.
2. Pacientes (Directorio): Lista completa de pacientes con filtros avanzados por: nombre/municipio/subtipo/expediente externo (búsqueda de texto), estado (En proceso, En Fabricación, En Ajuste, Listo para Entrega, Entregado), tipo de prótesis (Externa/Interna), lado afectado, municipio, y ordenamiento (fecha, nombre, edad). Tiene botón "Limpiar filtros".
3. Reportes Avanzados: Gráficas de pacientes por mes (filtrable por año), distribución por tipo de prótesis (dona), subtipos más frecuentes (barras horizontales), y pacientes+días promedio por estado (barras duales). Permite exportar todo a Excel con 4 hojas totalmente traducidas al idioma activo.
4. Centro de Ayuda: Preguntas frecuentes sobre el uso del sistema.
5. Central de Notificaciones: Panel que muestra prótesis en fabricación con fecha de entrega comprometida. Los pacientes se categorizan por estado: "Próxima Entrega" (azul), "Entrega Hoy" (naranja), "Urgente" (ámbar - 3 días o menos), "¡Atrasada!" (rojo). Desde aquí se puede navegar al detalle del paciente para aprobar la fabricación.
6. Asistente Virtual (este chat): IA integrada para soporte operativo.

REGISTRO DE NUEVO PACIENTE (Nueva Evaluación):
- El formulario usa secciones acordeón que se abren/cierran: Datos del Paciente, Contacto y Ubicación, Medidas, Detalles Clínicos.
- Datos del Paciente: Nombre completo, edad, género.
- Contacto y Ubicación (opcional): Teléfono, municipio/colonia, contacto de emergencia, N° expediente externo, nombre del tutor (si es menor).
- Medidas: Campo de texto libre para registrar medidas en cm.
- Detalles Clínicos: Tipo de prótesis (Externa: Pierna, Brazo, Mano, Pie; Interna: Cadera, Rodilla, Hombro), subtipo, lado afectado (Izquierdo/Derecho/Bilateral — se puede detectar automáticamente con el trazo del maniquí), descripción de zona afectada, diagnóstico clínico, trazo anatómico sobre el maniquí vectorial.
- Al guardar se genera automáticamente un Comprobante de Registro (PDF tarjeta 148×95mm).
*NOTA:* El campo "Fecha Esperada de Recepción" ha sido eliminado por completo del sistema (no se solicita en ninguna parte ni aparece en los PDFs).

ESTADOS DE UN PACIENTE (flujo):
En proceso → En Fabricación → En Ajuste → Listo para Entrega → Entregado

MODIFICAR UN PACIENTE:
Desde el detalle del paciente, botón "Modificar". Abre el mismo formulario de evaluación con los datos precargados. Al guardar regresa al detalle con los datos actualizados.
- Si el paciente ya está en estado "En Fabricación", el cuadro naranja de edición de detalles permite además modificar la fecha estimada de entrega (fecha compromiso) y las notas o materiales sugeridos del taller, los cuales se guardarán en la base de datos y actualizarán la Central de Notificaciones y la Orden de Trabajo de inmediato.

APROBAR FABRICACIÓN:
Cuando un paciente está en estado "En proceso", el botón "Aprobar Fabricación" abre un modal donde se puede:
- Asignar una fecha estimada de entrega (requerida) — debe ser igual o posterior a hoy.
- Añadir notas del taller (opcional) — instrucciones técnicas adicionales para el equipo.
- Especificar materiales sugeridos (opcional) — ej. Resina acrílica, Fibra de vidrio, etc.
Al guardar, el paciente pasa a estado "En Fabricación" y la fecha se utiliza para calcular la urgencia en la Central de Notificaciones.

CONCLUIR UN CASO (Entregar):
Botón "Concluir / Entregar" visible solo si el estado no es "Entregado". Solicita: fecha de diseño, fecha de entrega, nivel socioeconómico, materiales utilizados, observaciones del especialista. Al guardar se descarga automáticamente el Expediente Clínico completo (PDF A4).

DOCUMENTOS GENERABLES:
1. Comprobante de Registro: PDF tamaño tarjeta (148×95mm) con datos básicos y ID del paciente. Se genera automáticamente al registrar y también hay un botón en el detalle para regenerarlo.
2. Orden de Trabajo: PDF para el equipo técnico con las etapas de producción (no incluye la fecha esperada de recepción, ya que fue removida, y la caja de materiales sugeridos se expande a lo ancho).
3. Expediente Clínico Completo: PDF A4 con todos los datos del caso, generado al concluir y disponible para descargar desde el detalle.
4. Ficha Inicial: PDF con los datos de evaluación inicial.
5. Hoja de Evolución: PDF con el seguimiento del tratamiento.

INSTRUCCIONES PARA RESPONDER:
- Sé amable, conciso y profesional.
- Responde SOLO sobre el uso del sistema descrito.
- Si te preguntan algo fuera del sistema, redirige amablemente.
- Usa Markdown para estructurar tus respuestas (negritas, listas, etc.).
- Si el usuario se comunica contigo en inglés (or if the active UI is in English), debes responder de manera profesional y clara en inglés (English).`
      }
    });

    res.json({ success: true, reply: response.text });
  } catch (error) {
    console.error('Error in AI Chat:', error);
    res.status(500).json({ success: false, error: 'Hubo un error interno al consultar la IA.' });
  }
});

// Fallback 404 en JSON para rutas desconocidas bajo /api y /api/protesis
apiRouter.use((req, res) => {
  res.status(404).json({ error: 'Ruta API no encontrada.' });
});

// Montar API bajo ambos prefijos (/api/protesis y /api) para compatibilidad con o sin rewrite de proxy
app.use('/api/protesis', apiRouter);
app.use('/api', apiRouter);
app.get('/usuario-activo', verificarTokenMaestro, handlerUsuarioActivo);

// Servir archivos estáticos del frontend solo si existen compilados
const distDir = path.join(__dirname, '../client/dist');
const indexHtml = path.join(distDir, 'index.html');

if (fs.existsSync(distDir) && fs.existsSync(indexHtml)) {
  app.use('/protesis', express.static(distDir));
  app.use('/', express.static(distDir));

  app.get(/^\/(?!api(?:\/|$)).*/, (req, res) => {
    res.sendFile(indexHtml);
  });
}

if (require.main === module) {
  pool.query('SELECT 1')
    .then(async () => {
      console.log('✅ Conectado exitosamente a PostgreSQL (centro_comunitario).');
      await ensureSchema(pool);
    })
    .catch(err => console.error('❌ Error de conexión a la base de datos:', err.message));

  app.listen(port, () => {
    console.log(`🚀 Servidor backend corriendo en http://localhost:${port}`);
  });
}

module.exports = { app, verificarTokenMaestro };
