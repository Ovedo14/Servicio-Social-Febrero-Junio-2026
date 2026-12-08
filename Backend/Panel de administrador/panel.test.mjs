import test from 'node:test';
import assert from 'node:assert/strict';
import { crearControladorPanel, normalizar, filtrar, resumen, csv, tieneAviso } from './adminPanel.js';

const persona=(id,extra={})=>normalizar(id,{nombre:'Persona '+id,cursos:['Manitas Creativas'],tutor:{nombre:'Ángela'},medico:{alergias:'Ninguna',condiciones:'No'},...extra});
test('Una persona cuenta una vez aunque participe en varias actividades',()=>{
  const data=[persona('1',{cursos:['Manitas Creativas','Pequeños Héroes','Manitas Creativas'],satisfaccion:5}),persona('2',{satisfaccion:3})];
  const r=resumen(data);
  assert.equal(r.total,2);assert.equal(r.cursos.get('Manitas Creativas'),2);
  assert.equal(r.cursos.get('Pequeños Héroes'),1);assert.equal(r.promedio,4);assert.equal(r.votos,2);
});
test('Acepta nombres del formulario y la estructura anterior sin perder filtros',()=>{
  const p=normalizar('1',{nombre_participante:'Íñigo',nombre_tutor:'Ángela',curso:'TTF — Tocho',anio:2026,periodo:'Verano',alergia:'No'});
  assert.equal(filtrar([p],{busqueda:'inigo',curso:'Training the Future - Tocho',anio:'2026',periodo:'Verano'}).length,1);
  assert.equal(filtrar([p],{busqueda:'angela'}).length,1);
  assert.equal(filtrar([p],{anio:2025}).length,0);
});
test('No confunde una alergia negativa con un aviso ni inventa satisfacción',()=>{
  assert.equal(tieneAviso(persona('1',{medico:{alergias:'Ninguna.',condiciones:'No aplica'}})),false);
  assert.equal(tieneAviso(persona('2',{medico:{alergias:'Cacahuate',condiciones:'No'}})),true);
  assert.equal(resumen([persona('3')]).promedio,null);
});
test('Registros semanales excluyen fechas futuras y ausentes',()=>{
  const now=new Date('2026-12-09T12:00:00');
  const r=resumen([persona('1',{createdAt:'2026-12-07T10:00:00'}),persona('2',{createdAt:'2026-12-06T10:00:00'}),persona('3',{createdAt:'2026-12-10T10:00:00'}),persona('4')],now);
  assert.equal(r.semana,1);
});
test('CSV conserva caracteres y comillas, neutraliza fórmulas y omite información médica',()=>{
  const text=csv([persona('1',{nombre:'=HYPERLINK("x")',medico:{alergias:'DATO MEDICO'}})]);
  assert.ok(text.startsWith('\uFEFF'));assert.ok(text.includes("'=HYPERLINK"));assert.ok(text.includes('""x""'));
  assert.equal(text.includes('DATO MEDICO'),false);
});
function simulado() {
  let sesion, datos, fallo, role=true, stopped=0;
  return {
    servicio:{
      observarSesion(cb){sesion=cb;return()=>{};},
      async exigirAdministrador(){if(!role)throw Error('denegado');},
      observarParticipantes(cb,error){datos=cb;fallo=error;return()=>{stopped++;};}
    },
    sesion:async user=>sesion(user), datos:value=>datos(value), fallo:()=>fallo(),
    revocar:()=>{role=false;}, paradas:()=>stopped
  };
}
test('El controlador filtra, exporta y borra los datos al cerrar sesión',async()=>{
  const mock=simulado(), panel=crearControladorPanel(mock.servicio);
  panel.conectar();await mock.sesion({uid:'admin'});
  mock.datos([persona('1'),persona('2',{periodo:'Invierno'})]);
  assert.equal(panel.obtenerEstado().indicadores.total,2);
  panel.cambiarFiltros({periodo:'Invierno'});
  assert.equal(panel.obtenerEstado().indicadores.total,1);
  assert.ok((await panel.exportarCSV()).includes('Persona 2'));
  const externo=panel.obtenerEstado();externo.participantes[0].nombre='Alterado';
  assert.equal((await panel.obtenerParticipante('2')).nombre,'Persona 2');
  await mock.sesion(null);
  assert.equal(panel.obtenerEstado().participantes.length,0);
  assert.equal(mock.paradas(),1);await assert.rejects(panel.exportarCSV());
});
test('La revocación de permisos bloquea exportar y consultar detalles',async()=>{
  const mock=simulado(), panel=crearControladorPanel(mock.servicio);
  panel.conectar();await mock.sesion({uid:'admin'});mock.datos([persona('1')]);mock.revocar();
  await assert.rejects(panel.exportarCSV());await assert.rejects(panel.obtenerParticipante('1'));
  await mock.sesion({uid:'admin'});
  assert.equal(panel.obtenerEstado().estado,'sin-permisos');
  assert.equal(panel.obtenerEstado().participantes.length,0);
});
test('Un error de lectura elimina los registros anteriores y bloquea exportar',async()=>{
  const mock=simulado(), panel=crearControladorPanel(mock.servicio);
  panel.conectar();await mock.sesion({uid:'admin'});mock.datos([persona('1')]);mock.fallo();
  assert.equal(panel.obtenerEstado().estado,'error');
  assert.equal(panel.obtenerEstado().participantes.length,0);
  await assert.rejects(panel.exportarCSV());
});
