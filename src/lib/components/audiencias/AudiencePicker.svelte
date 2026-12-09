<script lang="ts">
	import { onMount } from 'svelte';
	import { audienciasAPI, type Audiencia, type CatalogoAudiencias, type PersonaAudiencia } from '$lib/api/audiencias';
	import { toast } from 'svelte-sonner';
	import { Search, Users, Truck } from 'lucide-svelte';

	interface Props { value: Audiencia; onChange: (value: Audiencia) => void; disabled?: boolean }
	let { value, onChange, disabled = false }: Props = $props();
	let catalogo = $state<CatalogoAudiencias>({ administrativos: [], conductores: [], areas: [], sedes: ['YOPAL', 'VILLANUEVA'] });
	let busqueda = $state('');
	let cargando = $state(false);
	let error = $state('');

	const personalizada: Extract<Audiencia, { modo: 'PERSONALIZADO' }> = {
		modo: 'PERSONALIZADO',
		administrativos: { incluido: true, modo: 'TODOS', areas: [], ids: [] },
		conductores: { incluido: true, modo: 'TODOS', sedes: [], ids: [] }
	};
	const grupos = $derived(value.modo === 'PERSONALIZADO' ? value : personalizada);

	async function cargar(q = '') {
		cargando = true;
		error = '';
		try { catalogo = await audienciasAPI.catalogo({ q }); }
		catch (e: any) { error = e?.message || 'No se pudo cargar el personal'; }
		finally { cargando = false; }
	}
	onMount(() => { void cargar(); });

	function cambiar(next: Audiencia) { if (!disabled) onChange(next); }
	function cambiarGrupo(tipo: 'administrativos' | 'conductores', cambios: Record<string, unknown>) {
		const base = grupos;
		cambiar({ ...base, [tipo]: { ...base[tipo], ...cambios } } as Audiencia);
	}
	function alternarId(tipo: 'administrativos' | 'conductores', persona: PersonaAudiencia, checked: boolean) {
		const ids = grupos[tipo].ids;
		cambiarGrupo(tipo, { ids: checked ? [...new Set([...ids, persona.id])] : ids.filter((id) => id !== persona.id) });
	}
	function cambiarArea(area: string, checked: boolean) {
		const areas = grupos.administrativos.areas;
		cambiarGrupo('administrativos', { areas: checked ? [...new Set([...areas, area])] : areas.filter((x) => x !== area) });
	}
	function cambiarSede(sede: string, checked: boolean) {
		const sedes = grupos.conductores.sedes;
		cambiarGrupo('conductores', { sedes: checked ? [...new Set([...sedes, sede])] : sedes.filter((x) => x !== sede) });
	}
	function mostrarPersona(persona: PersonaAudiencia, tipo: 'administrativos' | 'conductores') {
		return tipo === 'administrativos' ? `${persona.nombre} · ${persona.correo ?? 'sin correo'}` : `${persona.nombre} · ${persona.documento ?? 'sin documento'}${persona.sede ? ` · ${persona.sede}` : ''}`;
	}
</script>

<section class="audiencia-picker" aria-label="Destinatarios de la actividad">
	<header><div><strong>¿Quiénes deben responder?</strong><p>La lista se congela al publicar para poder identificar pendientes y ausencias.</p></div></header>
	<label class="modo-audiencia"><input type="radio" name="modo-audiencia" checked={value.modo === 'TODOS'} disabled={disabled} onchange={() => cambiar({ modo: 'TODOS' })} /><span><strong>Toda la empresa</strong><small>Todos los administrativos y conductores, excepto conductores inactivos.</small></span></label>
	<label class="modo-audiencia"><input type="radio" name="modo-audiencia" checked={value.modo === 'PERSONALIZADO'} disabled={disabled} onchange={() => cambiar(structuredClone(personalizada))} /><span><strong>Elegir grupos o personas</strong><small>Combina áreas, sedes y selecciones individuales.</small></span></label>
	{#if value.modo === 'PERSONALIZADO'}
		<div class="grupos-audiencia">
			<section class="grupo-audiencia">
				<label class="grupo-titulo"><input type="checkbox" checked={grupos.administrativos.incluido} disabled={disabled} onchange={(e) => cambiarGrupo('administrativos', { incluido: e.currentTarget.checked })} /><Users size={17}/><strong>Personal administrativo</strong></label>
				{#if grupos.administrativos.incluido}
					<select value={grupos.administrativos.modo} disabled={disabled} onchange={(e) => cambiarGrupo('administrativos', { modo: e.currentTarget.value, areas: [], ids: [] })}>
						<option value="TODOS">Todos los administrativos</option><option value="AREAS">Por áreas</option><option value="ESPECIFICOS">Personas específicas</option>
					</select>
					{#if grupos.administrativos.modo === 'AREAS'}<div class="opciones-audiencia">{#each catalogo.areas as area}<label><input type="checkbox" checked={grupos.administrativos.areas.includes(area)} disabled={disabled} onchange={(e) => cambiarArea(area, e.currentTarget.checked)} />{area}</label>{/each}</div>{/if}
					{#if grupos.administrativos.modo === 'ESPECIFICOS'}<div class="lista-audiencia">{#each catalogo.administrativos as persona (persona.id)}<label><input type="checkbox" checked={grupos.administrativos.ids.includes(persona.id)} disabled={disabled} onchange={(e) => alternarId('administrativos', persona, e.currentTarget.checked)} />{mostrarPersona(persona, 'administrativos')}</label>{/each}{#if !catalogo.administrativos.length}<small>Busca por nombre o correo para seleccionar.</small>{/if}</div>{/if}
				{/if}
			</section>
			<section class="grupo-audiencia">
				<label class="grupo-titulo"><input type="checkbox" checked={grupos.conductores.incluido} disabled={disabled} onchange={(e) => cambiarGrupo('conductores', { incluido: e.currentTarget.checked })} /><Truck size={17}/><strong>Conductores</strong></label>
				{#if grupos.conductores.incluido}
					<select value={grupos.conductores.modo} disabled={disabled} onchange={(e) => cambiarGrupo('conductores', { modo: e.currentTarget.value, sedes: [], ids: [] })}>
						<option value="TODOS">Todos los conductores</option><option value="SEDES">Por sede</option><option value="ESPECIFICOS">Conductores específicos</option>
					</select>
					{#if grupos.conductores.modo === 'SEDES'}<div class="opciones-audiencia">{#each catalogo.sedes as sede}<label><input type="checkbox" checked={grupos.conductores.sedes.includes(sede)} disabled={disabled} onchange={(e) => cambiarSede(sede, e.currentTarget.checked)} />{sede}</label>{/each}</div>{/if}
					{#if grupos.conductores.modo === 'ESPECIFICOS'}<div class="lista-audiencia">{#each catalogo.conductores as persona (persona.id)}<label><input type="checkbox" checked={grupos.conductores.ids.includes(persona.id)} disabled={disabled} onchange={(e) => alternarId('conductores', persona, e.currentTarget.checked)} />{mostrarPersona(persona, 'conductores')}</label>{/each}{#if !catalogo.conductores.length}<small>Busca por nombre o identificación para seleccionar.</small>{/if}</div>{/if}
				{/if}
			</section>
		</div>
		<div class="busqueda-audiencia"><Search size={16}/><input aria-label="Buscar personas" placeholder="Buscar personas por nombre, correo o identificación" bind:value={busqueda} disabled={disabled} onkeydown={(e) => e.key === 'Enter' && void cargar(busqueda)} /><button type="button" class="btn-secondary" disabled={disabled || cargando} onclick={() => void cargar(busqueda)}>{cargando ? 'Buscando…' : 'Buscar'}</button></div>
		{#if error}<p class="error-audiencia" role="alert">{error}</p>{/if}
	{/if}
</section>

<style>
	.audiencia-picker{display:grid;gap:.65rem;padding:1rem;border:1px solid var(--border-subtle,#d9e4df);border-radius:1rem;background:var(--surface,#fff)}
	header strong{font-size:.96rem;color:var(--text-primary,#1e2924)}
	header p{margin:.25rem 0 0;color:var(--text-muted,#66756f);font-size:.8rem}
	.modo-audiencia{display:flex;gap:.65rem;align-items:flex-start;padding:.75rem;border:1px solid var(--border-subtle,#d9e4df);border-radius:.7rem;cursor:pointer}
	.modo-audiencia:has(input:checked){border-color:var(--au-primary-strong,#006652);background:color-mix(in srgb,var(--au-primary-strong,#006652) 5%,white)}
	.modo-audiencia input,.grupo-titulo input,.opciones-audiencia input,.lista-audiencia input{accent-color:var(--au-primary-strong,#006652);margin-top:.2rem}
	.modo-audiencia span{display:grid;gap:.15rem}.modo-audiencia strong{font-size:.85rem}.modo-audiencia small{font-size:.75rem;color:var(--text-muted,#66756f)}
	.grupos-audiencia{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.75rem;padding-top:.3rem}
	.grupo-audiencia{display:grid;align-content:start;gap:.55rem;padding:.8rem;border:1px solid var(--border-subtle,#d9e4df);border-radius:.8rem}
	.grupo-titulo{display:flex;align-items:center;gap:.45rem;color:var(--text-primary,#1e2924);font-size:.84rem}.grupo-titulo svg{color:var(--au-primary-strong,#006652)}
	.grupo-audiencia select,.busqueda-audiencia input{min-width:0;height:2.35rem;padding:0 .65rem;border:1px solid var(--border-subtle,#d9e4df);border-radius:.55rem;background:white;color:var(--text-primary,#1e2924)}
	.opciones-audiencia,.lista-audiencia{display:grid;gap:.4rem;max-height:10rem;overflow:auto;padding:.55rem;border-radius:.55rem;background:var(--surface-muted,#f5f8f6);font-size:.76rem}
	.opciones-audiencia label,.lista-audiencia label{display:flex;align-items:flex-start;gap:.45rem}.lista-audiencia small{color:var(--text-muted,#66756f)}
	.busqueda-audiencia{display:flex;align-items:center;gap:.5rem;color:var(--text-muted,#66756f)}.busqueda-audiencia input{flex:1}
	.error-audiencia{margin:0;color:#b42318;font-size:.8rem}
	@media(max-width:700px){.grupos-audiencia{grid-template-columns:1fr}.busqueda-audiencia{flex-wrap:wrap}.busqueda-audiencia input{flex-basis:calc(100% - 2rem)}}
</style>
