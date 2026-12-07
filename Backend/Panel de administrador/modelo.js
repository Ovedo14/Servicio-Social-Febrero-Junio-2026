export const CURSOS = ['Manitas Creativas', 'Pequeños Héroes', 'Training the Future - Porras', 'Training the Future - Tocho', 'VeranoExploraTec', 'Otro'];
export const texto = value => typeof value === 'string' ? value.trim() : '';
export const clave = value => texto(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function cursoCanonico(value) {
  const name = texto(value);
  if (/^TTF\s*[—–-]\s*Porras$/i.test(name)) return CURSOS[2];
  if (/^TTF\s*[—–-]\s*Tocho$/i.test(name)) return CURSOS[3];
  return name;
}
export function normalizar(id, data = {}) {
  const cursos = [...new Set((Array.isArray(data.cursos) ? data.cursos : [data.curso]).map(cursoCanonico).filter(Boolean))];
  const created = data.createdAt?.toDate?.() ?? (data.createdAt ? new Date(data.createdAt) : null);
  return {
    id, nombre: texto(data.nombre || data.nombre_participante),
    edad: Number.isInteger(data.edad) && data.edad >= 0 ? data.edad : null,
    fechaNacimiento: texto(data.fechaNacimiento || data.nacimiento),
    cursos, curso: cursos.join(', '), periodo: texto(data.periodo), anio: data.anio == null ? '' : String(data.anio),
    tutor: {nombre: texto(data.tutor?.nombre || data.nombre_tutor), parentesco: texto(data.tutor?.parentesco || data.relacion), correo: texto(data.tutor?.correo || data.correo), telefono: texto(data.tutor?.telefono)},
    medico: {alergias: texto(data.medico?.alergias || data.alergia), condiciones: texto(data.medico?.condiciones || data.condicion), observaciones: texto(data.medico?.observaciones || data.adicional)},
    participacion: texto(data.participacion),
    satisfaccion: Number.isInteger(data.satisfaccion) && data.satisfaccion >= 1 && data.satisfaccion <= 5 ? data.satisfaccion : null,
    createdAt: created instanceof Date && !Number.isNaN(created.valueOf()) ? created : null
  };
}
export function tieneAviso(p) {
  // Es un aviso para revisión humana, nunca un diagnóstico ni una decisión de admisión.
  const negativos = new Set(['no', 'ninguna', 'ninguno', 'ningunas', 'ningunos', 'no aplica', 'n/a', 'sin alergias', 'sin condiciones']);
  return [p.medico.alergias, p.medico.condiciones].some(v => {
    const normalized = clave(v).replace(/[.!]+$/g, '').trim();
    return normalized && !negativos.has(normalized);
  });
}
export function filtrar(participantes, {busqueda = '', curso = '', periodo = '', anio = '', avisos = false} = {}) {
  const query = clave(busqueda);
  return participantes.filter(p => (!curso || p.cursos.includes(cursoCanonico(curso))) && (!periodo || p.periodo === periodo) && (!anio || p.anio === String(anio)) && (!avisos || tieneAviso(p)) && (!query || clave([p.nombre, p.tutor.nombre, p.tutor.correo].join(' ')).includes(query)));
}
export function resumen(participantes, now = new Date()) {
  const inicio = new Date(now); inicio.setHours(0,0,0,0); inicio.setDate(inicio.getDate() - (inicio.getDay() + 6) % 7);
  const cursos = new Map();
  for (const p of participantes) for (const c of p.cursos) cursos.set(c, (cursos.get(c) || 0) + 1);
  const votos = participantes.filter(p => p.satisfaccion !== null);
  return {total: participantes.length, semana: participantes.filter(p => p.createdAt && p.createdAt >= inicio && p.createdAt <= now).length, cursos, avisos: participantes.filter(tieneAviso).length, votos: votos.length, promedio: votos.length ? votos.reduce((sum,p) => sum + p.satisfaccion, 0) / votos.length : null};
}
export function csv(participantes) {
  const cell = value => {
    let s = String(value ?? '');
    if (/^[\s]*[=+@-]/.test(s) || /^[\t\r\n]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"','""') + '"';
  };
  const rows = [['Participante','Edad','Actividades','Periodo','Año','Tutor','Correo del tutor','Fecha de registro'], ...participantes.map(p => [p.nombre,p.edad,p.curso,p.periodo,p.anio,p.tutor.nombre,p.tutor.correo,p.createdAt?.toISOString() ?? ''])];
  return '\uFEFF' + rows.map(row => row.map(cell).join(',')).join('\r\n');
}
