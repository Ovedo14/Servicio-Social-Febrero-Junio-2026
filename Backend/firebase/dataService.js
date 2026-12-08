/**
 * Funciones para ENVIAR datos a Firestore (tipo "endpoints").
 *
 * Nada se envía al importar este archivo: cada función escribe en Firebase
 * solo cuando alguien la llama (por ejemplo, el formulario o el panel).
 *
 * Todas validan con schema.js antes de escribir y lanzan ValidationError
 * (con `error.field`) si algún dato está mal, para mostrarlo en el formulario.
 *
 * Importante: las reglas de Firestore deciden quién puede escribir.
 * - createParticipant: lo usa el formulario público.
 * - El resto: solo un administrador autenticado.
 */

import {
  getFirestore,
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  serverTimestamp,
} from "firebase/firestore";
import { app } from "./firebase.js";
import {
  COLLECTIONS,
  ValidationError,
  buildParticipantDoc,
  buildCourseDoc,
  validateStatus,
  validateCourseId,
} from "./schema.js";

export const db = getFirestore(app);

function docId(id, field = "id") {
  if (typeof id !== "string" || !id.trim() || id.includes("/") || id.length > 128) {
    throw new ValidationError(field, `El ${field} del documento no es válido.`);
  }
  return id.trim();
}

/* -------------------------- Participants --------------------------- */

/**
 * Guarda una inscripción nueva (la usa el formulario).
 * El documento queda con status "pending" y createdAt del servidor.
 *
 * @param {object} formData datos del formulario con la forma de docs/mock-participantes.json
 * @returns {Promise<string>} id del documento creado
 */
export async function createParticipant(formData) {
  const data = buildParticipantDoc(formData);
  const ref = await addDoc(collection(db, COLLECTIONS.PARTICIPANTS), {
    ...data,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

/**
 * Cambia el estado de una inscripción: "pending" | "approved" | "rejected".
 * (Panel de administrador)
 */
export async function updateParticipantStatus(participantId, status) {
  const id = docId(participantId, "participantId");
  await updateDoc(doc(db, COLLECTIONS.PARTICIPANTS, id), {
    status: validateStatus(status),
    updatedAt: serverTimestamp(),
  });
}

/** Elimina una inscripción. (Panel de administrador) */
export async function deleteParticipant(participantId) {
  const id = docId(participantId, "participantId");
  await deleteDoc(doc(db, COLLECTIONS.PARTICIPANTS, id));
}

/* ----------------------------- Courses ----------------------------- */

/**
 * Crea o reemplaza un curso. El id es un slug, ej. "manitas-creativas".
 * (Panel de administrador)
 * @returns {Promise<string>} id del curso
 */
export async function saveCourse(courseId, courseData) {
  const { id, doc: data } = buildCourseDoc(courseId, courseData);
  await setDoc(doc(db, COLLECTIONS.COURSES, id), {
    ...data,
    updatedAt: serverTimestamp(),
  });
  return id;
}

/** Activa o desactiva un curso. (Panel de administrador) */
export async function setCourseActive(courseId, active) {
  const id = validateCourseId(courseId, "courseId");
  await updateDoc(doc(db, COLLECTIONS.COURSES, id), {
    active: Boolean(active),
    updatedAt: serverTimestamp(),
  });
}

/* ---------------------------- Mock data ---------------------------- */

/**
 * Sube los datos de prueba (docs/mock-participantes.json) en una sola escritura.
 * Úsalo solo en desarrollo y con una cuenta de administrador.
 * Respeta los ids, status y createdAt del mock para que se vean igual que en el JSON.
 *
 * @param {{ courses: object, participants: object }} mock
 * @returns {Promise<{ courses: number, participants: number }>}
 */
export async function seedMockData(mock) {
  const courses = Object.entries(mock?.courses ?? {});
  const participants = Object.entries(mock?.participants ?? {});
  if (courses.length + participants.length > 500) {
    throw new ValidationError("mock", "Firestore permite máximo 500 escrituras por lote.");
  }

  const batch = writeBatch(db);

  for (const [courseId, data] of courses) {
    const { id, doc: course } = buildCourseDoc(courseId, data);
    batch.set(doc(db, COLLECTIONS.COURSES, id), course);
  }

  for (const [participantId, data] of participants) {
    const participant = buildParticipantDoc(data);
    batch.set(doc(db, COLLECTIONS.PARTICIPANTS, docId(participantId, "participantId")), {
      ...participant,
      status: validateStatus(data.status ?? "pending"),
      createdAt: data.createdAt ? new Date(data.createdAt) : serverTimestamp(),
    });
  }

  await batch.commit();
  return { courses: courses.length, participants: participants.length };
}

export { ValidationError };
