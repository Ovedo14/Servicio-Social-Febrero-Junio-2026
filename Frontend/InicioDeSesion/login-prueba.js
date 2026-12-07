
import { iniciarSesion } from "../../Backend/InicioDeSesion/login.js";

import { servicioAuthFirebase } from "../../Backend/InicioDeSesion/servicioAuthFirebase.js";

const formulario = document.getElementById("formLogin");
const mensaje = document.getElementById("mensaje");
const boton = document.getElementById("botonLogin");

formulario.addEventListener("submit", async (evento) => {
  evento.preventDefault();

  const correo = document.getElementById("correo").value;
  const contrasena = document.getElementById("contrasena").value;

  boton.disabled = true;
  mensaje.textContent = "Verificando credenciales...";

  try {
    const usuario = await iniciarSesion(
      { correo, contrasena },
      servicioAuthFirebase
    );

    mensaje.textContent =
      `Acceso administrativo confirmado: ${usuario.correo}`;

    formulario.reset();

    // Redirección pendiente hasta proteger el dashboard.

  } catch (error) {
    mensaje.textContent = error.message;
  } finally {
    boton.disabled = false;
  }
});
