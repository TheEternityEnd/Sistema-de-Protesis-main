import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './i18n'
import App from './App.jsx'
import axios from 'axios'

axios.defaults.withCredentials = true;

// Interceptor global para redirigir todas las llamadas de la API a través del Proxy Inverso
axios.interceptors.request.use((config) => {
  if (config.url) {
    // Convierte http(s)://localhost:5000/api/... o http(s)://<host>:5000/api/... a /api/protesis/...
    config.url = config.url.replace(/^https?:\/\/[^/]+:5000\/api\//, '/api/protesis/');
    // Si la ruta ya es relativa como /api/..., la reescribe a /api/protesis/...
    if (config.url.startsWith('/api/') && !config.url.startsWith('/api/protesis/')) {
      config.url = config.url.replace(/^\/api\//, '/api/protesis/');
    }
  }
  return config;
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
