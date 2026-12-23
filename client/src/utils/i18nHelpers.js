import i18n from '../i18n';

export const getDateLocale = () =>
  i18n.language?.startsWith('en') ? 'en-US' : 'es-MX';

export const formatLocalizedDate = (raw, options = { day: '2-digit', month: 'short', year: 'numeric' }) => {
  if (raw == null || raw === '') return i18n.t('common.not_available');
  try {
    const isDateOnly =
      typeof raw === 'string' &&
      (raw.endsWith('T00:00:00.000Z') || !raw.includes('T'));
    const safeStr = isDateOnly ? raw.split('T')[0] + 'T12:00:00' : raw;
    const d = new Date(safeStr);
    if (Number.isNaN(d.getTime())) return i18n.t('common.invalid_date');
    return d.toLocaleDateString(getDateLocale(), options);
  } catch {
    return i18n.t('common.invalid_date');
  }
};

export const translateStatus = (estado) => {
  const key = (estado || 'en proceso')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return i18n.t(`data.status.${key}`, { defaultValue: estado || i18n.t('details.status') });
};

export const translateProsthesisType = (tipo) => {
  if (!tipo) return '';
  const key = tipo.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return i18n.t(`data.type.${key}`, { defaultValue: tipo });
};

export const translateGender = (genero) => {
  if (!genero) return '';
  const key = genero.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return i18n.t(`data.gender.${key}`, { defaultValue: genero });
};

export const translateSide = (lado) => {
  if (!lado) return i18n.t('common.not_available');
  const key = lado.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return i18n.t(`data.side.${key}`, { defaultValue: lado });
};

export const translateProsthesisSubtype = subtipo => {
    const claves = new Map([
        ['cadera', 'hip'],
        ['rodilla', 'knee'],
        ['pierna transfemoral', 'transfemoral_leg'],
        ['pierna transfemoral (completa)', 'transfemoral_leg']
    ]);

    const valor = String(subtipo || '').trim().toLowerCase();
    const clave = claves.get(valor);

    return clave
        ? i18n.t(`evaluation.subtypes.${clave}`)
        : (subtipo || '');
};
