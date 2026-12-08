/**
 * Conecta el formulario de registro (Frontend/Formulario/formulario.html)
 * con Firestore usando createParticipant() de dataService.js.
 *
 * Los campos son los del prototipo (Google Form). Aquí solo se traducen los
 * valores del HTML a los que se guardan en la base (ver docs/estructura-firestore.md):
 * leer campos -> armar objeto -> createParticipant() (valida con schema.js y
 * guarda en "participants") -> mostrar confirmación o el error.
 */

import { createParticipant, ValidationError } from "../firebase/dataService.js";

// value del checkbox en el HTML -> { id del documento en "courses", nombre visible }
const COURSES = {
  "Manitas Creativas": { id: "manitas-creativas", name: "Manitas Creativas" },
  "Pequeños Héroes": { id: "pequenos-heroes", name: "Pequeños Héroes" },
  "Training the Future - Porras": { id: "ttf-porras", name: "Training the Future – Porras" },
  "Training the Future - Tocho": { id: "ttf-tocho", name: "Training the Future – Tocho" },
  VeranoExploraTec: { id: "verano-exploratec", name: "VeranoExploraTec" },
  Otro: { id: "otro", name: "Otro" },
};

const TERMS = { Verano: "summer", Invierno: "winter" };
const PREVIOUS = { Si: "yes", No: "no", "No estoy seguro": "unsure" };

// Campo de schema.js -> name del input en el HTML (para marcar el error).
const FIELD_TO_INPUT = {
  "guardian.name": "nombre_tutor",
  "guardian.email": "correo",
  "guardian.relationship": "relacion",
  "participant.fullName": "nombre_participante",
  "participant.birthDate": "nacimiento",
  "participant.age": "edad",
  "participant.previousParticipation": "participacion",
  courses: "cursos[]",
  term: "periodo",
  year: "anio",
  "health.conditions": "condicion",
  "health.allergies": "alergia",
  "health.notes": "adicional",
  expectedSatisfaction: "satisfaccion",
};

function buildFormData(form) {
  const f = new FormData(form);
  const get = (name) => (f.get(name) ?? "").toString().trim();
  const nacimiento = get("nacimiento");

  return {
    guardian: {
      name: get("nombre_tutor"),
      email: get("correo"),
      relationship: get("relacion"),
    },
    participant: {
      fullName: get("nombre_participante"),
      // Mediodía local para que la fecha no se recorra un día por la zona horaria.
      birthDate: nacimiento ? `${nacimiento}T12:00:00` : "",
      age: get("edad"),
      previousParticipation: PREVIOUS[get("participacion")] ?? "",
    },
    courses: f.getAll("cursos[]").map((value) => COURSES[value]).filter(Boolean),
    term: TERMS[get("periodo")] ?? "",
    year: get("anio"),
    health: {
      conditions: get("condicion"),
      allergies: get("alergia"),
      notes: get("adicional"),
    },
    expectedSatisfaction: get("satisfaccion"),
  };
}

function init() {
  const form = document.getElementById("registro-participantes");
  if (!form) return;

  const submitButton = document.getElementById("enviar");
  const errorBox = document.getElementById("mensaje-error");
  const confirmation = document.getElementById("confirmacion");
  const anotherButton = document.getElementById("otra-respuesta");

  function clearErrors() {
    errorBox.hidden = true;
    errorBox.textContent = "";
    form.querySelectorAll(".campo-invalido").forEach((el) => el.classList.remove("campo-invalido"));
  }

  function showError(message, field) {
    errorBox.textContent = message;
    errorBox.hidden = false;

    const key = field?.startsWith("courses") ? "courses" : field;
    const inputName = FIELD_TO_INPUT[key];
    const input = inputName ? form.querySelector(`[name="${inputName}"]`) : null;
    if (input) {
      const isChoice = input.type === "radio" || input.type === "checkbox";
      const target = isChoice ? input.closest("fieldset") ?? input : input;
      target.classList.add("campo-invalido");
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      input.focus({ preventScroll: true });
    } else {
      errorBox.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearErrors();

    // Validación nativa del navegador (required, type="email", etc.).
    if (!form.reportValidity()) return;

    submitButton.disabled = true;
    submitButton.textContent = "Enviando…";

    try {
      await createParticipant(buildFormData(form));
      form.reset();
      confirmation.hidden = false;
      location.hash = "#confirmacion";
    } catch (error) {
      if (error instanceof ValidationError) {
        showError(error.message, error.field);
      } else {
        console.error("Error al guardar en Firestore:", error);
        showError(
          error?.code === "permission-denied"
            ? "No tenemos permiso para guardar el registro. Avisa a la coordinación."
            : "No se pudo enviar el registro. Revisa tu conexión e inténtalo de nuevo."
        );
      }
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = "Enviar registro";
    }
  });

  anotherButton?.addEventListener("click", () => {
    confirmation.hidden = true;
    clearErrors();
  });
}

init();
