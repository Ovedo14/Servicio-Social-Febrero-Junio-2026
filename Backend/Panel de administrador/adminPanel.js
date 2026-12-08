import { filtrar, resumen, csv } from './modelo.js';

const copia = value => structuredClone(value);
const FILTROS = {busqueda:'', curso:'', periodo:'', anio:'', avisos:false};

/**
 * Backend del panel, sin modificar el HTML ni otros módulos.
 * El frontend decide cómo mostrar cada actualización.
 */
export function crearControladorPanel(servicio) {
  let registros=[], filtros={...FILTROS}, estado='desconectado';
  let detenerDatos, detenerSesion, version=0;
  let onCambio=()=>{}, onError=()=>{};

  function snapshot() {
    const participantes=filtrar(registros,filtros).sort((a,b)=>
      (b.createdAt?.valueOf() || 0)-(a.createdAt?.valueOf() || 0) ||
      a.nombre.localeCompare(b.nombre,'es'));
    const indicadores=resumen(participantes);
    return copia({
      estado, filtros, participantes, totalSinFiltrar:registros.length,
      indicadores:{...indicadores,cursos:[...indicadores.cursos].map(([curso,total])=>({curso,total}))}
    });
  }
  function emitir() { onCambio(snapshot()); }
  function limpiar(nuevoEstado) {
    detenerDatos?.(); detenerDatos=undefined;
    registros=[]; estado=nuevoEstado; emitir();
  }
  async function verificarLectura() {
    if(estado!=='listo') throw new Error('No hay una lectura autorizada de participantes.');
    await servicio.exigirAdministrador();
  }

  return {
    conectar(callbacks={}) {
      this.desconectar();
      onCambio=callbacks.onCambio || (()=>{});
      onError=callbacks.onError || (()=>{});
      estado='verificando'; emitir();
      detenerSesion=servicio.observarSesion(async usuario=>{
        const actual=++version;
        limpiar(usuario?'verificando':'sin-sesion');
        if(!usuario)return;
        try {
          await servicio.exigirAdministrador();
          if(actual!==version)return;
          estado='cargando'; emitir();
          detenerDatos=servicio.observarParticipantes(datos=>{
            if(actual!==version)return;
            registros=datos;estado='listo';emitir();
          },()=>{
            if(actual!==version)return;
            limpiar('error');
            onError(new Error('No se pudieron consultar los registros. Revisa la conexión y los permisos de Firestore.'));
          });
        }catch{
          if(actual!==version)return;
          limpiar('sin-permisos');
          onError(new Error('Esta cuenta no tiene permisos de administrador.'));
        }
      },()=>{
        ++version;limpiar('error');
        onError(new Error('No se pudo verificar la sesión de administrador.'));
      });
      return ()=>this.desconectar();
    },
    cambiarFiltros(nuevos={}) {
      const next={...filtros};
      for(const key of ['busqueda','curso','periodo','anio']) {
        if(key in nuevos) next[key]=String(nuevos[key] ?? '').trim();
      }
      if('avisos' in nuevos) next.avisos=nuevos.avisos===true;
      filtros=next;emitir();return snapshot();
    },
    limpiarFiltros() {filtros={...FILTROS};emitir();return snapshot();},
    obtenerEstado: snapshot,
    async obtenerParticipante(id) {
      const actual=version;
      await verificarLectura();
      if(actual!==version || estado!=='listo') throw new Error('La sesión cambió.');
      const participante=registros.find(p=>p.id===id);
      return participante ? copia(participante) : undefined;
    },
    async exportarCSV() {
      const actual=version;
      await verificarLectura();
      if(actual!==version || estado!=='listo') throw new Error('La sesión cambió.');
      return csv(filtrar(registros,filtros));
    },
    desconectar() {
      ++version;detenerSesion?.();detenerSesion=undefined;
      limpiar('desconectado');
    }
  };
}

/** Usa la configuración Firebase que ya existe en el proyecto. */
export async function crearPanelFirebase() {
  const servicio=await import('./servicioParticipantes.js');
  return crearControladorPanel(servicio);
}

export { normalizar, filtrar, resumen, tieneAviso, csv, CURSOS } from './modelo.js';
