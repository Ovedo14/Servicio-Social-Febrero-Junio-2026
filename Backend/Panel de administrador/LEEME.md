# Backend del panel de administrador

Este cambio solo incluye esta carpeta. No modifica el formulario, inicio de sesión, Firebase compartido, PDF, reglas de acceso, hosting ni archivos del frontend.

## Funciones

- Consulta en tiempo real de la colección Firestore `participantes`.
- Requiere una sesión Firebase con el custom claim `admin: true`, coherente con la rama de autenticación existente.
- Resumen del conjunto filtrado: registros, registros de la semana (desde el lunes, hora local), actividades con inscritos, avisos reportados y promedio de satisfacción con número de respuestas.
- Una inscripción puede contener varias actividades. Se cuenta una vez como participante y una vez en cada actividad seleccionada. Si una persona llena varios formularios, cada documento sigue contando como un registro; no se deduplican personas por nombre.
- Búsqueda sin distinguir acentos, filtros de actividad, periodo, año y avisos.
- Lista CSV con escape de comillas y protección contra fórmulas. No incluye información médica.
- Al cerrar sesión o fallar una lectura, elimina la copia de los datos y bloquea la exportación.

## Conexión desde el frontend

El HTML actual de `main` no carga `adminPanel.js`. Este backend queda listo para que el responsable del frontend lo conecte. Los imports `firebase/app`, `firebase/auth` y `firebase/firestore` deben resolverse con el empaquetador o import map del proyecto; es el mismo formato que utiliza el archivo Firebase compartido.

```js
import { crearPanelFirebase } from '../../Backend/Panel de administrador/adminPanel.js';
const panel = await crearPanelFirebase();
const detener = panel.conectar({
  onCambio: ({estado, participantes, indicadores}) => {
    // Mostrar estado; actualizar tabla, tarjetas y barras con estos datos.
    console.log(estado, participantes.length, indicadores.total);
  },
  onError: error => console.error(error.message)
});
panel.cambiarFiltros({curso: 'Manitas Creativas', periodo: 'Verano', anio: '2026'});
panel.cambiarFiltros({busqueda: 'nombre del tutor', avisos: true});
const contenidoCSV = await panel.exportarCSV(); // El frontend descarga este texto.
const participante = await panel.obtenerParticipante('id-del-documento');
detener(); // Al salir del panel.
```

Estados: `desconectado`, `verificando`, `sin-sesion`, `sin-permisos`, `cargando`, `listo`, `error`. Los datos solo están confirmados en `listo`. El listener espera una respuesta del servidor y no presenta una caché vacía como lectura exitosa.

## Datos

Se conserva la compatibilidad con `curso` individual de la rama de PDF y se admite `cursos` como arreglo, acorde con las casillas del formulario. También se admiten nombres planos del formulario:

```js
{
  nombre: 'Nombre del participante',
  edad: 9,
  fechaNacimiento: '2017-01-01',
  cursos: ['Manitas Creativas', 'Pequeños Héroes'],
  periodo: 'Verano', anio: 2026,
  tutor: {nombre: 'Nombre del tutor', parentesco: 'Madre', correo: 'tutor@example.com'},
  medico: {alergias: 'Ninguna', condiciones: 'Ninguna', observaciones: ''},
  satisfaccion: 5,
  createdAt: /* Timestamp de Firestore */
}
```

No guarda ni modifica participantes. No implementa login ni crea cuentas. Los avisos señalan texto para revisión humana; no equivalen a un diagnóstico. Las fechas ausentes no se cuentan como registros nuevos y una satisfacción ausente no se convierte en cero.

## Requisitos externos pendientes

El formulario todavía debe guardar documentos en `participantes`, y las reglas de Firestore deben permitir su lectura exclusivamente a administradores. La validación del rol en este módulo no sustituye esas reglas. No se desplegaron reglas ni se verificó el contenido de la base real. Las consultas leen la colección completa; para volúmenes grandes habrá que implementar agregaciones y paginación desde el servidor.

## Pruebas

Desde la raíz del repositorio con Node.js 24:

```sh
node --test "Backend/Panel de administrador/panel.test.mjs"
```

Las pruebas usan un servicio simulado; no escriben ni consultan Firebase.
