<script lang="ts">
	import { onMount } from 'svelte'
	import { toast } from 'svelte-sonner'
	import { hseqApi } from '$lib/api/hseq'
	import { hseqActividadesPortalApi } from '$lib/api/hseq-actividades-portal'
	import { getMeta, setMeta } from '$lib/offline/forms-db'
	import { portalSession } from '$lib/stores/portalStore'

	let { portal = false }: { portal?: boolean } = $props()
	type Activity = {
		id: string
		vigencia: number
		mes: number
		periodo_nombre?: string | null
		periodo_numero?: number
		periodo_desde?: string | null
		periodo_hasta?: string | null
		estado: string
		fecha_entrega?: string | null
		observacion?: string | null
		evidencia?: { id: string; actividad: string; estado: string; archivos: { id: string; nombre_archivo: string; mime_type: string; tamano_bytes: number }[] } | null
		asignacion: { codigo: string; actividad: string; documento: string; formato?: string | null; fecha_limite?: string | null; instrucciones?: string | null; frecuencia?: string; requisito?: { codigo: string; nombre: string } | null; requisitos?: { codigo: string; nombre: string }[] }
		destinatario: { sede_nombre?: string | null }
	}
	const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
	let actividades = $state<Activity[]>([])
	let cargando = $state(true)
	let actualizando = $state(false)
	let error = $state('')
	let ocupada = $state<string | null>(null)
	let sinConexion = $state(false)
	let seleccionados = $state<Record<string, File[]>>({})
	let observaciones = $state<Record<string, string>>({})
	let filtro = $state('PENDIENTES')
	const abiertas = (item: Activity) => ['PENDIENTE', 'SOLICITADA', 'REQUIERE_AJUSTE'].includes(item.estado)
	const pendientes = $derived(actividades.filter(abiertas))
	const visibles = $derived(filtro === 'TODAS' ? actividades : filtro === 'PENDIENTES' ? pendientes : actividades.filter((item) => item.estado === filtro))

	async function cargar(silencioso = false) {
		if (silencioso) actualizando = true
		else cargando = true
		error = ''
		if (portal && !actividades.length) {
			try {
				const conductorId = $portalSession?.conductor.id
				const cache = conductorId ? await getMeta<Activity[]>(`hseq-activities:${conductorId}`) : undefined
				if (cache?.length) {
					actividades = cache
					cargando = false
				}
			} catch { /* El cache es una mejora; la red sigue siendo la fuente de la asignación. */ }
		}
		try {
			actividades = portal ? await hseqActividadesPortalApi.listar() : await hseqApi.misActividades()
			if (portal && $portalSession?.conductor.id) await setMeta(`hseq-activities:${$portalSession.conductor.id}`, actividades)
			sinConexion = false
		} catch (cause) {
			sinConexion = !navigator.onLine
			error = actividades.length ? '' : cause instanceof Error ? cause.message : 'No se pudieron cargar tus actividades.'
		} finally {
			cargando = false
			actualizando = false
		}
	}

	onMount(() => {
		const actualizarConexion = () => { sinConexion = !navigator.onLine; if (navigator.onLine) void cargar(); }
		window.addEventListener('online', actualizarConexion)
		window.addEventListener('offline', actualizarConexion)
		const refrescar = () => { if (document.visibilityState === 'visible' && navigator.onLine) void cargar(); };
		const timer = window.setInterval(refrescar, 15000);
		document.addEventListener('visibilitychange', refrescar);
		actualizarConexion()
		return () => {
			window.clearInterval(timer); document.removeEventListener('visibilitychange', refrescar);
			window.removeEventListener('online', actualizarConexion)
			window.removeEventListener('offline', actualizarConexion)
		}
	})

	function archivosSeleccionados(id: string, event: Event) {
		const input = event.currentTarget as HTMLInputElement
		seleccionados = { ...seleccionados, [id]: Array.from(input.files ?? []) }
	}

	async function enviar(item: Activity) {
		const archivos = seleccionados[item.id] ?? []
		if (!archivos.length) return toast.error('Selecciona al menos un archivo para entregar.')
		ocupada = item.id
		try {
			if (portal) await hseqActividadesPortalApi.subir(item.id, archivos, observaciones[item.id])
			else await hseqApi.subirEvidenciaAsignada(item.id, archivos, observaciones[item.id])
			seleccionados = { ...seleccionados, [item.id]: [] }
			toast.success('Evidencia enviada para revisión.')
			await cargar(true)
		} catch (cause) {
			toast.error(cause instanceof Error ? cause.message : 'No se pudo enviar la evidencia.')
		} finally {
			ocupada = null
		}
	}

	async function descargar(item: Activity, archivo: Activity['evidencia'] extends infer E ? any : never) {
		try {
			const result = portal
				? await hseqActividadesPortalApi.descargar(item.id, item.evidencia!.id, archivo.id)
				: await hseqApi.descargarArchivoActividad(item.id, item.evidencia!.id, archivo.id)
			window.open(result.url, '_blank', 'noopener,noreferrer')
		} catch (cause) {
			toast.error(cause instanceof Error ? cause.message : 'No se pudo abrir el archivo.')
		}
	}

	function fecha(value?: string | null) {
		if (!value) return 'Sin fecha límite'
		return new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(value))
	}
	function estadoLabel(value: string) {
		return ({ PENDIENTE: 'Pendiente', SOLICITADA: 'Solicitada', RECIBIDA: 'En revisión', APROBADA: 'Aprobada', REQUIERE_AJUSTE: 'Requiere ajustes', NO_APLICA: 'No aplica' } as Record<string, string>)[value] ?? value
	}
	function frecuenciaLabel(value?: string) {
		return ({ UNICA: 'Única vez', DIARIA: 'Diaria', SEMANAL: 'Semanal', QUINCENAL: 'Quincenal', MENSUAL: 'Una vez al mes', BIMESTRAL: 'Bimestral', TRIMESTRAL: 'Trimestral', SEMESTRAL: 'Semestral', ANUAL: 'Anual' } as Record<string, string>)[value ?? ''] ?? value
	}
</script>

<svelte:head><title>Mis actividades HSEQ / PESV</title></svelte:head>

<main class="activities">
	<header class="hero">
		<div><span class="eyebrow">HSEQ · PESV</span><h1>Mis actividades</h1><p>Revisa los soportes que te solicitaron y envíalos desde aquí.</p></div>
		<button class="refresh" onclick={() => cargar(true)} disabled={actualizando}>{actualizando ? 'Actualizando…' : 'Actualizar'}</button>
	</header>

	<section class="summary" aria-label="Resumen de actividades">
		<div><strong>{pendientes.length}</strong><span>Pendientes</span></div>
		<div><strong>{actividades.filter((item) => item.estado === 'RECIBIDA').length}</strong><span>En revisión</span></div>
		<div><strong>{actividades.filter((item) => item.estado === 'APROBADA').length}</strong><span>Aprobadas</span></div>
	</section>

	<div class="list-heading"><div><h2>Actividades asignadas</h2><p>{actividades.length} periodos de entrega</p></div>
		<label class="filter">Mostrar<select bind:value={filtro}><option value="PENDIENTES">Pendientes</option><option value="TODAS">Todas</option><option value="RECIBIDA">En revisión</option><option value="APROBADA">Aprobadas</option><option value="REQUIERE_AJUSTE">Requieren ajustes</option></select></label>
	</div>

	{#if portal && sinConexion && actividades.length}<p class="notice">Sin conexión: esta lista viene de la última consulta guardada. Para cargar soportes necesitas internet.</p>{/if}
	{#if cargando}<div class="empty">Cargando tus actividades…</div>
	{:else if error}<div class="error" role="alert">{error}<button onclick={() => cargar()}>Intentar de nuevo</button></div>
	{:else if visibles.length === 0}<div class="empty">{actividades.length ? 'No hay actividades en este filtro.' : 'Todavía no tienes actividades asignadas.'}</div>
	{:else}
		<div class="cards">
			{#each visibles as item (item.id)}
				{@const puedeEnviar = abiertas(item)}
				<article class="card">
					<div class="card-title"><div><span class="code">{item.asignacion.codigo} · {item.vigencia}</span><h3>{item.asignacion.documento}</h3><p>{item.asignacion.actividad}</p></div><span class={`badge ${item.estado.toLowerCase()}`}>{estadoLabel(item.estado)}</span></div>
					<div class="meta"><span>{item.periodo_nombre ?? `${meses[item.mes - 1]} ${item.vigencia}`}</span>{#if item.asignacion.frecuencia}<span>{frecuenciaLabel(item.asignacion.frecuencia)}</span>{/if}<span>Entrega: {fecha(item.asignacion.fecha_limite)}</span>{#if item.destinatario.sede_nombre}<span>{item.destinatario.sede_nombre}</span>{/if}</div>
					{#if item.asignacion.requisitos?.length}<div class="requirement"><strong>Requisitos relacionados</strong>{#each item.asignacion.requisitos as requisito (requisito.codigo)}<span>{requisito.codigo} · {requisito.nombre}</span>{/each}</div>{:else if item.asignacion.requisito}<p class="requirement"><strong>{item.asignacion.requisito.codigo}</strong> · {item.asignacion.requisito.nombre}</p>{/if}
					{#if item.observacion}<p class="instructions"><strong>{item.estado === 'REQUIERE_AJUSTE' ? 'Corrección solicitada' : 'Observación'}:</strong> {item.observacion}</p>{/if}
					{#if item.asignacion.instrucciones}<p class="instructions">{item.asignacion.instrucciones}</p>{/if}
					{#if item.evidencia?.archivos?.length}
						<div class="files"><strong>Archivos enviados</strong>{#each item.evidencia.archivos as file (file.id)}<button class="file" onclick={() => descargar(item, file)}>{file.nombre_archivo}<span>{Math.max(1, Math.round(file.tamano_bytes / 1024))} KB · Abrir</span></button>{/each}</div>
					{/if}
					{#if puedeEnviar}
						<div class="upload-box"><label>Adjuntar soportes<input type="file" multiple onchange={(event) => archivosSeleccionados(item.id, event)} /><small>PDF, imágenes u otros documentos · máximo 50 MB cada uno</small></label>
							{#if seleccionados[item.id]?.length}<p class="selected">{seleccionados[item.id].length} archivo(s) seleccionado(s): {seleccionados[item.id].map((file) => file.name).join(', ')}</p>{/if}
							<label>Observación (opcional)<textarea rows="2" bind:value={observaciones[item.id]} placeholder="Agrega un contexto para quien revisará el soporte."></textarea></label>
							{#if portal && sinConexion}<p class="selected">Sin conexión: la lista guardada se puede consultar, pero la carga requiere internet.</p>{/if}
							{#if sinConexion}<p class="selected">Sin conexión: la carga requiere internet.</p>{/if}
							<button class="submit" disabled={ocupada === item.id || !seleccionados[item.id]?.length || sinConexion} onclick={() => enviar(item)}>{ocupada === item.id ? 'Enviando archivos…' : item.estado === 'REQUIERE_AJUSTE' ? 'Enviar corrección' : 'Enviar evidencia'}</button>
						</div>
					{:else if item.estado === 'RECIBIDA'}<p class="notice">Tu evidencia fue recibida y está pendiente de revisión.</p>
					{:else if item.estado === 'APROBADA'}<p class="notice success">Esta entrega fue aprobada.</p>{/if}
				</article>
			{/each}
		</div>
	{/if}
</main>

<style>
	.activities{max-width:none;margin:0;padding:clamp(20px,4vw,40px);color:var(--text-primary,#19352f)}.hero,.list-heading,.card-title{display:flex;justify-content:space-between;align-items:flex-start;gap:18px}.hero{align-items:center;margin-bottom:24px}.eyebrow,.code{color:var(--emerald-700,#08745b);font-size:.78rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase}.hero h1{margin:7px 0;font-size:clamp(1.8rem,4vw,2.4rem);letter-spacing:-.04em}.hero p,.list-heading p,.card-title p{margin:0;color:var(--text-muted,#60736d)}.refresh,.filter select{border:1px solid var(--border-emphasis,#cbd9d4);border-radius:10px;background:white;color:var(--emerald-800,#19473c);padding:10px 14px;font-weight:700}.summary{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:34px}.summary div{padding:18px;border:1px solid var(--border-default,#dce7e2);border-radius:14px;background:var(--bg-surface,#f8fbf9);display:flex;flex-direction:column;gap:4px}.summary strong{font-size:1.6rem;color:var(--emerald-700,#08664f)}.summary span,.meta{color:var(--text-muted,#657770);font-size:.9rem}.list-heading{align-items:center;margin-bottom:14px}.list-heading h2{margin:0 0 4px;font-size:1.25rem}.filter{display:flex;align-items:center;gap:8px;font-size:.9rem;color:var(--text-secondary,#5b7068)}.cards{display:grid;gap:14px}.card{border:1px solid var(--border-default,#dce7e2);border-radius:16px;padding:20px;background:var(--bg-surface,#fff);box-shadow:var(--shadow-card,0 5px 16px #19352f08)}.card-title{align-items:center}.card-title h3{margin:6px 0;font-size:1.1rem}.card-title p{line-height:1.45}.badge{flex:none;border-radius:999px;padding:7px 11px;background:#eef3f0;color:#465d54;font-size:.8rem;font-weight:800}.badge.pendiente,.badge.solicitada{background:#fff4d8;color:#765300}.badge.requiere_ajuste{background:#fff0e5;color:#a34b0d}.badge.recibida{background:#e8f1ff;color:#325b95}.badge.aprobada,.badge.no_aplica{background:#e5f5eb;color:#246646}.meta{display:flex;flex-wrap:wrap;gap:8px 18px;margin:14px 0}.requirement,.instructions{padding:10px 12px;border-radius:10px;background:var(--bg-base,#f4f8f6);color:var(--text-secondary,#546961);font-size:.92rem;line-height:1.5}.files{display:grid;gap:6px;margin:14px 0}.files>strong{font-size:.9rem}.file{display:flex;justify-content:space-between;gap:12px;text-align:left;border:0;border-bottom:1px solid var(--border-default,#e1e9e5);background:transparent;padding:10px 4px;color:var(--emerald-700,#126b56);cursor:pointer}.file span{color:var(--text-muted,#6d7f79)}.upload-box{display:grid;gap:12px;margin-top:16px;padding:16px;border:1px dashed var(--border-emphasis,#a9c5b8);border-radius:12px;background:var(--bg-base,#f8fbf9)}.upload-box label{display:grid;gap:6px;font-weight:700;font-size:.9rem}.upload-box input,.upload-box textarea{font:inherit}.upload-box small{font-weight:400;color:var(--text-muted,#6a7d75)}.upload-box textarea{resize:vertical;border:1px solid var(--border-emphasis,#cbd9d4);border-radius:8px;padding:9px}.selected{margin:0;color:var(--text-secondary,#526b60);font-size:.88rem;overflow-wrap:anywhere}.submit{justify-self:start;border:0;border-radius:10px;padding:11px 16px;background:var(--emerald-700,#08745b);color:white;font-weight:800;cursor:pointer}.submit:disabled,.refresh:disabled{opacity:.55;cursor:not-allowed}.notice{margin:14px 0 0;color:#45647c}.notice.success{color:#246646}.empty,.error{padding:28px;border:1px dashed var(--border-emphasis,#cbd9d4);border-radius:14px;text-align:center;color:var(--text-muted,#60736d)}.error{color:#9b3d36}.error button{display:block;margin:12px auto 0;background:none;border:0;color:var(--emerald-700,#08664f);font-weight:800;cursor:pointer}@media(max-width:640px){.hero,.list-heading,.card-title{align-items:stretch;flex-direction:column}.summary{gap:8px}.summary div{padding:13px}.file{align-items:flex-start;flex-direction:column}.activities{padding:20px 14px}}
</style>
