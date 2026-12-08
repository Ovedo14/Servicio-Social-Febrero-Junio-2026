/**
 * Validación y armado de documentos para Firestore.
 *
 * Este archivo NO importa Firebase: solo recibe datos, los limpia, los valida
 * y regresa el objeto con la forma exacta que se guarda en Firestore.
 * Así se puede probar sin conectarse a la base de datos.
 *
 * Estructura documentada en docs/estructura-firestore.md
 * Ejemplos en docs/mock-participantes.json
 */

export const COLLECTIONS = Object.freeze({
  PARTICIPANTS: "participants",
  COURSES: "courses",
});

export const TERMS = Object.freeze(["summer", "winter"]);
export const STATUSES = Object.freeze(["pending", "approved", "rejected"]);
export const RELATIONSHIPS = Object.freeze(["Padre", "Madre", "Tutor legal", "Otro familiar", "Otro"]);
export const PREVIOUS_PARTICIPATION = Object.freeze(["yes", "no", "unsure"]);

/** Respuestas que significan "no tiene" y no cuentan como alerta médica. */
const NONE_ANSWERS = /^(no|ningun[ao]?s?|n\/a|na|nada|no aplica|sin alergias|sin condiciones|-)\.?$/i;

const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_FORMAT = /^\d{10}$/;
const COURSE_ID_FORMAT = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CONTROL_CHARS = /[\x00-\x1F\x7F]/;

export class ValidationError extends Error {
  constructor(field, message) {
    super(message);
    this.name = "ValidationError";
    this.field = field;
  }
}

/* ----------------------------- Helpers ----------------------------- */

function text(value, field, { required = true, min = 1, max = 120 } = {}) {
  const clean = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (!clean) {
    if (required) throw new ValidationError(field, `El campo "${field}" es obligatorio.`);
    return null;
  }
  if (clean.length < min || clean.length > max || CONTROL_CHARS.test(clean)) {
    throw new ValidationError(field, `El campo "${field}" debe tener entre ${min} y ${max} caracteres válidos.`);
  }
  return clean;
}

function integer(value, field, { min, max, required = true } = {}) {
  if (value === null || value === undefined || value === "") {
    if (required) throw new ValidationError(field, `El campo "${field}" es obligatorio.`);
    return null;
  }
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new ValidationError(field, `El campo "${field}" debe ser un número entero entre ${min} y ${max}.`);
  }
  return n;
}

function oneOf(value, field, allowed, { required = true } = {}) {
  if (value === null || value === undefined || value === "") {
    if (required) throw new ValidationError(field, `El campo "${field}" es obligatorio.`);
    return null;
  }
  if (!allowed.includes(value)) {
    throw new ValidationError(field, `El campo "${field}" debe ser uno de: ${allowed.join(", ")}.`);
  }
  return value;
}

function email(value, field) {
  const clean = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!clean || clean.length > 254 || !EMAIL_FORMAT.test(clean)) {
    throw new ValidationError(field, `El campo "${field}" debe ser un correo válido.`);
  }
  return clean;
}

function date(value, field) {
  const d = value instanceof Date ? value : new Date(value);
  if (value === null || value === undefined || value === "" || Number.isNaN(d.getTime())) {
    throw new ValidationError(field, `El campo "${field}" debe ser una fecha válida.`);
  }
  return d;
}

function courseId(value, field = "courses.id") {
  const id = typeof value === "string" ? value.trim() : "";
  if (!COURSE_ID_FORMAT.test(id) || id.length > 60) {
    throw new ValidationError(field, `El campo "${field}" debe ser un id en minúsculas con guiones (ej. "manitas-creativas").`);
  }
  return id;
}

/* -------------------------- Participants --------------------------- */

function hasInfo(answer) {
  return Boolean(answer) && !NONE_ANSWERS.test(answer);
}

function courses(value) {
  const items = Array.isArray(value) ? value : [];
  if (items.length === 0) {
    throw new ValidationError("courses", "Selecciona al menos un curso o proyecto.");
  }
  if (items.length > 10) {
    throw new ValidationError("courses", "Se seleccionaron demasiados cursos.");
  }
  const seen = new Set();
  return items
    .map((c, i) => ({
      id: courseId(c?.id, `courses[${i}].id`),
      name: text(c?.name, `courses[${i}].name`, { max: 80 }),
    }))
    .filter((c) => !seen.has(c.id) && seen.add(c.id));
}

/**
 * Arma el documento de una inscripción nueva con los campos del prototipo
 * (Google Form de "Vista del formulario").
 *
 * - `status` siempre empieza en "pending" (no se acepta del formulario).
 * - `health.hasAlert` se calcula aquí: true si condiciones o alergias tienen
 *   algo distinto de "ninguna", "no", "n/a", etc.
 * - `courseIds` se deriva de `courses` para poder filtrar con array-contains.
 * - `createdAt` lo agrega el servicio con serverTimestamp().
 *
 * @returns {object} documento listo para Firestore (sin createdAt)
 * @throws {ValidationError}
 */
export function buildParticipantDoc(data = {}) {
  const g = data.guardian ?? {};
  const p = data.participant ?? {};
  const h = data.health ?? {};

  const selected = courses(data.courses);
  const conditions = text(h.conditions, "health.conditions", { max: 1000 });
  const allergies = text(h.allergies, "health.allergies", { max: 1000 });

  return {
    guardian: {
      name: text(g.name, "guardian.name", { min: 2 }),
      email: email(g.email, "guardian.email"),
      relationship: oneOf(g.relationship, "guardian.relationship", RELATIONSHIPS),
    },
    participant: {
      fullName: text(p.fullName, "participant.fullName", { min: 2 }),
      birthDate: date(p.birthDate, "participant.birthDate"),
      age: integer(p.age, "participant.age", { min: 0, max: 99 }),
      previousParticipation: oneOf(
        p.previousParticipation,
        "participant.previousParticipation",
        PREVIOUS_PARTICIPATION
      ),
    },
    courses: selected,
    courseIds: selected.map((c) => c.id),
    term: oneOf(data.term, "term", TERMS),
    year: integer(data.year, "year", { min: 2024, max: 2100, required: false }),
    health: {
      conditions,
      allergies,
      notes: text(h.notes, "health.notes", { max: 1000 }),
      hasAlert: hasInfo(conditions) || hasInfo(allergies),
    },
    expectedSatisfaction: integer(data.expectedSatisfaction, "expectedSatisfaction", {
      min: 1,
      max: 5,
      required: false,
    }),
    status: "pending",
  };
}

export function validateStatus(status) {
  return oneOf(status, "status", STATUSES);
}

/* ----------------------------- Courses ----------------------------- */

/**
 * Arma el documento de un curso. El id del documento es un slug (ej. "ttf-tocho").
 * @returns {{ id: string, doc: object }}
 */
export function buildCourseDoc(id, data = {}) {
  const minAge = integer(data.minAge, "minAge", { min: 3, max: 17 });
  const maxAge = integer(data.maxAge, "maxAge", { min: 3, max: 17 });
  if (minAge > maxAge) {
    throw new ValidationError("minAge", "La edad mínima no puede ser mayor que la máxima.");
  }
  return {
    id: courseId(id, "id"),
    doc: {
      name: text(data.name, "name", { max: 80 }),
      term: oneOf(data.term, "term", TERMS),
      year: integer(data.year, "year", { min: 2024, max: 2100 }),
      minAge,
      maxAge,
      capacity: integer(data.capacity, "capacity", { min: 1, max: 1000 }),
      active: data.active === undefined ? true : Boolean(data.active),
    },
  };
}

export { courseId as validateCourseId };
