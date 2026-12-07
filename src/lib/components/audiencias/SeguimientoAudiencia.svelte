<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { audienciasAPI, type Seguimiento, type SeguimientoDestinatario } from '$lib/api/audiencias';
	import { Search, RefreshCw, Users } from 'lucide-svelte';
	interface Props { tipo: 'ENCUESTA' | 'ASISTENCIA' | 'EVALUACION'; id: string; puedeGestionar?: boolean }
	let { tipo, id, puedeGestionar = false }: Props = $props();
	let datos = $state<Seguimiento | null>(null); let cargando = $state(true); let busqueda = $state(''); let error = $state('');
	const etiquetas: Record<string,string> = { PENDIENTE:'Pendiente', RESPONDIDA:'Respondió', ASISTIO:'Asistió', NO_ASISTIO:'No asistió', VENCIDA:'Vencida', JUSTIFICADA:'Justificada' };
	const completados = $derived((datos?.conteos.RESPONDIDA ?? 0)+(datos?.conteos.ASISTIO ?? 0));
	const pendientes = $derived((datos?.conteos.PENDIENTE ?? 0)+(datos?.conteos.VENCIDA ?? 0)+(datos?.conteos.NO_ASISTIO ?? 0));
	const filtrados = $derived((datos?.destinatarios ?? []).filter((p) => !busqueda.trim() || [p.nombre,p.correo,p.sede,...p.areas].some((x) => x?.toLocaleLowerCase().includes(busqueda.trim().toLocaleLowerCase()))));
	const resumenAudiencia = $derived.by(() => {
		const audiencia = datos?.audiencia;
		if (!audiencia || audiencia.modo === 'TODOS') return 'Todos los usuarios';
		const partes: string[] = [];
		if (audiencia.administrativos.incluido) {
			const grupo = audiencia.administrativos;
			partes.push(grupo.modo === 'AREAS' ? `Administrativos de ${grupo.areas.join(', ')}` : grupo.modo === 'ESPECIFICOS' ? `Administrativos específicos: ${datos?.destinatarios.filter((p) => p.tipo === 'ADMINISTRATIVO').map((p) => p.nombre).join(', ')}` : 'Todos los administrativos');
		}
		if (audiencia.conductores.incluido) {
			const grupo = audiencia.conductores;
			partes.push(grupo.modo === 'SEDES' ? `Conductores de ${grupo.sedes.join(', ')}` : grupo.modo === 'ESPECIFICOS' ? `Conductores específicos: ${datos?.destinatarios.filter((p) => p.tipo === 'CONDUCTOR').map((p) => p.nombre).join(', ')}` : 'Todos los conductores');
		}
		return partes.join(' · ');
	});
	async function cargar() { try { datos=await audienciasAPI.seguimiento(tipo,id); error=''; } catch(e:any) { error=e?.message||'No se pudo cargar el seguimiento'; } finally { cargando=false; } }
	async function justificar(persona: SeguimientoDestinatario) { const motivo=window.prompt(`Motivo para justificar a ${persona.nombre}:`)?.trim(); if(!motivo) return; try { await audienciasAPI.justificar(tipo,id,persona.id,motivo); toast.success('Ausencia justificada'); await cargar(); } catch(e:any) { toast.error(e?.message||'No se pudo justificar'); } }
	let timer: ReturnType<typeof setInterval>;
	onMount(()=>{ void cargar(); timer=setInterval(()=>{if(document.visibilityState==='visible')void cargar();},30000); });
	onDestroy(()=>clearInterval(timer));
</script>

{#if datos?.seguimiento}
	<section class="seguimiento page-card" aria-label="Seguimiento de participantes">
		<header><div><span class="eyebrow">SEGUIMIENTO DE PARTICIPANTES</span><h2><Users size={18}/> Quién debe responder</h2><p><strong>Dirigida a:</strong> {resumenAudiencia}</p><p>La lista de convocados se actualiza cada 30 segundos.</p></div><button type="button" class="btn-secondary" aria-label="Actualizar seguimiento" onclick={() => void cargar()}><RefreshCw size={16}/></button></header>
		<div class="resumen-seguimiento"><article><strong>{datos.total}</strong><span>Convocados</span></article><article><strong>{completados}</strong><span>Completaron</span></article><article><strong>{pendientes}</strong><span>Pendientes o vencidos</span></article><article><strong>{datos.conteos.JUSTIFICADA ?? 0}</strong><span>Justificados</span></article></div>
		<label class="buscar-seguimiento"><Search size={16}/><input bind:value={busqueda} placeholder="Filtrar por nombre, correo, área o sede" aria-label="Filtrar destinatarios"/></label>
		{#if cargando}<p class="estado-seguimiento">Cargando destinatarios…</p>{:else if error}<p class="estado-seguimiento error">{error}</p>{:else if filtrados.length===0}<p class="estado-seguimiento">No hay destinatarios que coincidan.</p>{:else}<div class="tabla-seguimiento"><div class="fila-seguimiento encabezado"><span>Persona</span><span>Área / sede</span><span>Estado</span><span>Fecha</span><span></span></div>{#each filtrados as persona (persona.id)}<div class="fila-seguimiento"><span><strong>{persona.nombre}</strong><small>{persona.tipo==='CONDUCTOR'?'Conductor':'Administrativo'}{persona.correo?` · ${persona.correo}`:''}{persona.motivo_justificacion?` · Motivo: ${persona.motivo_justificacion}`:''}</small></span><span>{persona.tipo==='CONDUCTOR'?(persona.sede||'Sin sede'):(persona.areas.join(', ')||'Sin área')}</span><span><i class="estado-chip" class:completo={persona.estado==='RESPONDIDA'||persona.estado==='ASISTIO'} class:pendiente={persona.estado==='PENDIENTE'} class:ausente={persona.estado==='NO_ASISTIO'||persona.estado==='VENCIDA'}>{etiquetas[persona.estado]||persona.estado}</i></span><span>{persona.respondido_at?new Intl.DateTimeFormat('es-CO',{dateStyle:'short',timeStyle:'short'}).format(new Date(persona.respondido_at)):'—'}</span><span>{#if puedeGestionar && ['PENDIENTE','VENCIDA','NO_ASISTIO'].includes(persona.estado)}<button class="btn-link" type="button" onclick={() => void justificar(persona)}>Justificar</button>{/if}</span></div>{/each}</div>{/if}
	</section>
{/if}

<style>
	.seguimiento{display:grid;gap:1rem;margin-block:1rem;padding:1rem 1.2rem}.seguimiento header{display:flex;justify-content:space-between;align-items:center;gap:1rem}.seguimiento h2{display:flex;align-items:center;gap:.5rem;margin:.25rem 0;font-size:1.05rem}.seguimiento h2 svg{color:var(--au-primary-strong,#006652)}.seguimiento header p{margin:0;color:var(--text-muted,#66756f);font-size:.8rem}.eyebrow{font-size:.67rem;font-weight:800;letter-spacing:.1em;color:var(--au-primary-strong,#006652)}
	.resumen-seguimiento{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:.6rem}.resumen-seguimiento article{display:grid;gap:.2rem;padding:.7rem;border:1px solid var(--border-subtle,#d9e4df);border-radius:.7rem}.resumen-seguimiento strong{font-size:1.25rem}.resumen-seguimiento span,.fila-seguimiento small{color:var(--text-muted,#66756f);font-size:.75rem}.buscar-seguimiento{display:flex;align-items:center;gap:.5rem;padding:0 .7rem;border:1px solid var(--border-subtle,#d9e4df);border-radius:.6rem;color:var(--text-muted,#66756f)}.buscar-seguimiento input{width:100%;height:2.5rem;border:0;outline:0;background:transparent}.tabla-seguimiento{display:grid;overflow:auto}.fila-seguimiento{display:grid;grid-template-columns:minmax(12rem,1.4fr) minmax(8rem,1fr) minmax(8rem,.8fr) minmax(8rem,.75fr) auto;align-items:center;gap:.65rem;padding:.65rem .5rem;border-top:1px solid var(--border-subtle,#e1e8e4);font-size:.78rem}.fila-seguimiento>span:first-child{display:grid;gap:.2rem}.fila-seguimiento.encabezado{border:0;color:var(--text-muted,#66756f);font-size:.7rem;font-weight:700;text-transform:uppercase}.estado-chip{display:inline-flex;width:max-content;padding:.28rem .5rem;border-radius:999px;background:#eef2f0;color:#57655f;font-style:normal;font-size:.7rem;font-weight:700}.estado-chip.completo{background:#e6f5ef;color:#08734f}.estado-chip.pendiente{background:#fff3d8;color:#8a5b00}.estado-chip.ausente{background:#fde9e7;color:#ad261d}.btn-link{border:0;background:none;color:var(--au-primary-strong,#006652);font-weight:700;cursor:pointer}.estado-seguimiento{margin:0;color:var(--text-muted,#66756f);font-size:.85rem}.estado-seguimiento.error{color:#b42318}@media(max-width:760px){.resumen-seguimiento{grid-template-columns:repeat(2,minmax(0,1fr))}.fila-seguimiento{min-width:700px}.tabla-seguimiento{overflow:auto}}
</style>
