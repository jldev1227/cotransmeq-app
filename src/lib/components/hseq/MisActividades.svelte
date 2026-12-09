<script lang="ts">
	import { onMount } from 'svelte'
	import { toast } from 'svelte-sonner'
	import { hseqApi } from '$lib/api/hseq'
	import { hseqActividadesPortalApi } from '$lib/api/hseq-actividades-portal'
	import { getMeta, setMeta } from '$lib/offline/forms-db'
	import { portalSession } from '$lib/stores/portalStore'
	import { CalendarDays, ChevronDown, ClipboardList, FileText, MapPin, Paperclip, RefreshCw, Search, Upload } from 'lucide-svelte'

	let { portal = false }: { portal?: boolean } = $props()
	type ActivityRequirement = {
		id?: string
		codigo: string
		nombre: string
		items?: { id: string; nombre: string }[]
		alcance_evidencias?: 'SELECCIONADAS' | 'REQUISITO_COMPLETO'
	}
	type Activity = {
		id: string
		vigencia: number
		mes: number
		periodo_nombre?: string | null
		periodo_desde?: string | null
		periodo_hasta?: string | null
		estado: string
		fecha_entrega?: string | null
		observacion?: string | null
		evidencia?: { id: string; actividad: string; estado: string; archivos: { id: string; nombre_archivo: string; mime_type: string; tamano_bytes: number }[] } | null
		asignacion: { codigo: string; actividad: string; documento: string; formato?: string | null; fecha_limite?: string | null; instrucciones?: string | null; frecuencia?: string; requisito?: ActivityRequirement | null; requisitos?: ActivityRequirement[] }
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
	let abiertaId = $state<string | null>(null)
	let filtro = $state('TODAS')
	let busqueda = $state('')
	const abiertas = (item: Activity) => ['PENDIENTE', 'SOLICITADA', 'REQUIERE_AJUSTE'].includes(item.estado)
	const pendientes = $derived(actividades.filter(abiertas))
	const visibles = $derived((filtro === 'TODAS' ? actividades : filtro === 'PENDIENTES' ? pendientes : actividades.filter((item) => item.estado === filtro)).filter((item) => {
		const texto = busqueda.trim().toLocaleLowerCase('es')
		return !texto || [item.asignacion.codigo, item.asignacion.actividad, item.asignacion.documento, item.periodo_nombre ?? '', item.asignacion.formato ?? ''].some((valor) => valor.toLocaleLowerCase('es').includes(texto))
	}))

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
		agregarArchivos(id, Array.from(input.files ?? []))
		input.value = ''
	}

	function agregarArchivos(id: string, nuevos: File[]) {
		if (nuevos.some((file) => file.size > 50 * 1024 * 1024)) {
			toast.error('Cada archivo puede pesar hasta 50 MB.')
			return
		}
		const actuales = seleccionados[id] ?? []
		const claves = new Set(actuales.map((file) => `${file.name}:${file.size}:${file.lastModified}`))
		const unicos = nuevos.filter((file) => {
			const clave = `${file.name}:${file.size}:${file.lastModified}`
			if (claves.has(clave)) return false
			claves.add(clave)
			return true
		})
		seleccionados = { ...seleccionados, [id]: [...actuales, ...unicos] }
	}

	function soltarArchivos(id: string, event: DragEvent) {
		event.preventDefault()
		if (event.dataTransfer?.files?.length) agregarArchivos(id, Array.from(event.dataTransfer.files))
	}

	function quitarArchivo(id: string, indice: number) {
		seleccionados = { ...seleccionados, [id]: (seleccionados[id] ?? []).filter((_, index) => index !== indice) }
	}

	async function enviar(item: Activity) {
		const archivos = seleccionados[item.id] ?? []
		if (!archivos.length) return toast.error('Selecciona al menos un archivo para entregar.')
		const actualizar = item.estado === 'RECIBIDA'
		ocupada = item.id
		try {
			if (portal) await hseqActividadesPortalApi.subir(item.id, archivos, observaciones[item.id], actualizar)
			else await hseqApi.subirEvidenciaAsignada(item.id, archivos, observaciones[item.id], actualizar)
			seleccionados = { ...seleccionados, [item.id]: [] }
			observaciones = { ...observaciones, [item.id]: '' }
			abiertaId = null
			toast.success(actualizar ? 'Evidencia actualizada y enviada nuevamente a revisión.' : 'Evidencia enviada para revisión.')
			await cargar(true)
		} catch (cause) {
			toast.error(cause instanceof Error ? cause.message : 'No se pudo enviar la evidencia.')
		} finally {
			ocupada = null
		}
	}

	async function retirarArchivo(item: Activity, archivo: NonNullable<Activity['evidencia']>['archivos'][number]) {
		if (item.estado !== 'RECIBIDA' || !item.evidencia) return
		if (item.evidencia.archivos.length <= 1) return toast.error('Adjunta y verifica un reemplazo antes de retirar el único soporte.')
		if (!window.confirm(`¿Retirar “${archivo.nombre_archivo}” de esta entrega?`)) return
		ocupada = item.id
		try {
			if (portal) await hseqActividadesPortalApi.retirarArchivo(item.id, item.evidencia.id, archivo.id)
			else await hseqApi.retirarArchivoActividad(item.id, item.evidencia.id, archivo.id)
			toast.success('Adjunto retirado. El cambio quedó registrado en auditoría.')
			await cargar(true)
		} catch (cause) {
			toast.error(cause instanceof Error ? cause.message : 'No se pudo retirar el adjunto.')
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
	function toggleActividad(id: string) {
		abiertaId = abiertaId === id ? null : id
	}
</script>

<svelte:head><title>Mis actividades HSEQ / PESV</title></svelte:head>

<main class="activities">
	<header class="page-heading">
		<div class="heading-copy">
			<span class="heading-icon"><ClipboardList size={23} strokeWidth={1.8} /></span>
			<div><span class="eyebrow">HSEQ / PESV · ENTREGA DE SOPORTES</span><h1>Mis actividades</h1><p>Consulta lo solicitado, prepara tus archivos y sigue el estado de cada entrega.</p></div>
		</div>
		<button class="refresh" type="button" onclick={() => cargar(true)} disabled={actualizando}><RefreshCw size={16} class={actualizando ? 'spinning' : ''} />{actualizando ? 'Actualizando…' : 'Actualizar'}</button>
	</header>

	<div class="list-toolbar">
		<div><span class="eyebrow">SEGUIMIENTO</span><h2>Actividades asignadas</h2><p>{visibles.length} de {actividades.length} periodos de entrega</p></div>
		<div class="toolbar-actions">
			<label class="activity-search"><Search size={17} /><input type="search" bind:value={busqueda} placeholder="Buscar actividad o código" aria-label="Buscar actividad o código" /></label>
			<label class="filter"><span>Estado</span><select bind:value={filtro}><option value="TODAS">Todos los estados</option><option value="PENDIENTES">Pendientes de entrega</option><option value="PENDIENTE">Pendiente</option><option value="SOLICITADA">Solicitada</option><option value="RECIBIDA">En revisión</option><option value="APROBADA">Aprobada</option><option value="REQUIERE_AJUSTE">Requiere ajustes</option><option value="NO_APLICA">No aplica</option></select></label>
		</div>
	</div>
	{#if portal && sinConexion && actividades.length}<p class="notice">Sin conexión: esta lista viene de la última consulta guardada. Para cargar soportes necesitas internet.</p>{/if}
	{#if cargando}<div class="empty">Cargando tus actividades…</div>
	{:else if error}<div class="empty error" role="alert">{error}<button onclick={() => cargar()}>Intentar de nuevo</button></div>
	{:else if visibles.length === 0}<div class="empty">{actividades.length ? 'No hay actividades en este filtro.' : 'Todavía no tienes actividades asignadas.'}</div>
	{:else}
		<div class="activity-list">
			{#each visibles as item (item.id)}
				{@const editarEnRevision = item.estado === 'RECIBIDA' && item.evidencia?.estado === 'CARGADA'}
				{@const puedeEnviar = abiertas(item) || editarEnRevision}
				{@const abierta = abiertaId === item.id}
				<article class="activity-item" class:expanded={abierta}>
					<button class="activity-row" aria-expanded={abierta} aria-controls={`activity-detail-${item.id}`} onclick={() => toggleActividad(item.id)}>
						<span class="row-chevron" class:rotated={abierta}><ChevronDown size={18} /></span>
						<span class="row-main"><span class="row-code">{item.asignacion.codigo} <span>· {item.vigencia}</span></span><strong>{item.asignacion.actividad}</strong><span class="row-document">{item.asignacion.documento}</span></span>
						<span class="row-period"><strong>{item.periodo_nombre ?? `${meses[item.mes - 1]} ${item.vigencia}`}</strong><small><CalendarDays size={13} /> Límite: {fecha(item.asignacion.fecha_limite)}</small></span>
						<span class={`badge ${item.estado.toLowerCase()}`}>{estadoLabel(item.estado)}</span>
						<span class="row-action">{#if puedeEnviar}<Upload size={15} /> {abierta ? 'Cerrar carga' : editarEnRevision ? 'Editar evidencia' : 'Adjuntar'}{:else}Ver detalle{/if}</span>
					</button>

					{#if abierta}
						<div class="activity-detail" id={`activity-detail-${item.id}`}>
							<div class="detail-meta">
								{#if item.asignacion.frecuencia}<span>{frecuenciaLabel(item.asignacion.frecuencia)}</span>{/if}
								{#if item.destinatario.sede_nombre}<span><MapPin size={13} /> {item.destinatario.sede_nombre}</span>{/if}
								<span>Fecha límite: {fecha(item.asignacion.fecha_limite)}</span>
							</div>
							{#if item.asignacion.requisitos?.length}
								<section class="requirement"><strong>Requisitos y evidencias solicitadas</strong>{#each item.asignacion.requisitos as requisito (requisito.codigo)}<div class="requirement-scope"><span>{requisito.codigo} · {requisito.nombre}</span>{#if requisito.items?.length}<small>{requisito.alcance_evidencias === 'SELECCIONADAS' ? 'Evidencias seleccionadas' : 'Evidencias del requisito'}</small><ul>{#each requisito.items as evidencia (evidencia.id)}<li>{evidencia.nombre}</li>{/each}</ul>{/if}</div>{/each}</section>
							{:else if item.asignacion.requisito}<p class="requirement"><strong>{item.asignacion.requisito.codigo}</strong> · {item.asignacion.requisito.nombre}</p>{/if}
							{#if item.observacion}<p class="instructions"><strong>{item.estado === 'REQUIERE_AJUSTE' ? 'Corrección solicitada' : 'Observación'}:</strong> {item.observacion}</p>{/if}
							{#if item.asignacion.instrucciones}<p class="instructions">{item.asignacion.instrucciones}</p>{/if}
							{#if item.evidencia?.archivos?.length}
								<div class="files"><strong><Paperclip size={15} /> Soportes enviados</strong>{#each item.evidencia.archivos as file (file.id)}<div class="file-entry"><button class="file" onclick={() => descargar(item, file)}><span><FileText size={15} /> {file.nombre_archivo}</span><small>{Math.max(1, Math.round(file.tamano_bytes / 1024))} KB · Abrir</small></button>{#if editarEnRevision}<button class="remove-file" type="button" disabled={ocupada === item.id || item.evidencia.archivos.length <= 1} title={item.evidencia.archivos.length <= 1 ? 'Adjunta primero un reemplazo para conservar al menos un soporte.' : 'Retirar este adjunto'} onclick={() => retirarArchivo(item, file)}>Retirar</button>{/if}</div>{/each}</div>
							{/if}
							{#if puedeEnviar}
								<div class="upload-panel">
									<div class="upload-heading"><div><strong>{editarEnRevision ? 'Editar evidencia enviada' : item.estado === 'REQUIERE_AJUSTE' ? 'Reemplaza o completa tus soportes' : 'Adjunta tus soportes'}</strong><p>{editarEnRevision ? 'Agrega archivos nuevos o retira un soporte mientras HSEQ revisa la entrega. El historial conservará los cambios.' : 'Selecciona archivos o arrástralos a esta zona. Puedes enviar varios a la vez.'}</p></div><span>Máx. 50 MB por archivo</span></div>
									<label class="dropzone" for={`activity-files-${item.id}`} ondragover={(event) => event.preventDefault()} ondrop={(event) => soltarArchivos(item.id, event)}>
										<span class="upload-icon"><Upload size={20} /></span><strong>Haz clic para elegir archivos o arrástralos aquí</strong><small>PDF, imágenes y documentos · varios archivos permitidos</small>
										<input id={`activity-files-${item.id}`} type="file" multiple onchange={(event) => archivosSeleccionados(item.id, event)} />
										<span class="choose-files">Seleccionar archivos</span>
									</label>
									{#if seleccionados[item.id]?.length}<div class="selected-files" aria-live="polite"><strong>{seleccionados[item.id].length} archivo(s) listo(s)</strong>{#each seleccionados[item.id] as file, index (`${file.name}-${file.lastModified}-${index}`)}<div class="selected-file"><FileText size={15} /><span>{file.name}<small>{(file.size / 1024 / 1024).toFixed(2)} MB</small></span><button type="button" aria-label={`Quitar ${file.name}`} onclick={() => quitarArchivo(item.id, index)}>Quitar</button></div>{/each}</div>{/if}
									<label class="observation">Observación <span>(opcional)</span><textarea rows="2" bind:value={observaciones[item.id]} placeholder="Agrega contexto para quien revisará el soporte."></textarea></label>
									{#if sinConexion}<p class="offline-note">Sin conexión: la carga requiere internet.</p>{/if}
									<div class="upload-actions"><button class="submit" disabled={ocupada === item.id || !seleccionados[item.id]?.length || sinConexion} onclick={() => enviar(item)}>{ocupada === item.id ? 'Enviando archivos…' : editarEnRevision ? 'Enviar actualización' : item.estado === 'REQUIERE_AJUSTE' ? 'Enviar corrección' : 'Enviar evidencia'}</button><span>{editarEnRevision ? 'La entrega seguirá en revisión con los soportes actualizados.' : 'El equipo HSEQ revisará tu entrega.'}</span></div>
								</div>
							{:else if item.estado === 'RECIBIDA'}<p class="notice">Tu evidencia fue recibida y está pendiente de revisión.</p>
							{:else if item.estado === 'APROBADA'}<p class="notice success">Esta entrega fue aprobada.</p>{/if}
						</div>
					{/if}
				</article>
			{/each}
		</div>
	{/if}
</main>

<style>
	.activities { width: 100%; padding: clamp(16px, 2.4vw, 30px); color: var(--text-primary, #19352f); }
	.page-heading { display: flex; align-items: center; justify-content: space-between; gap: 24px; padding: 22px 24px; margin-bottom: 16px; border: 1px solid var(--border-default, #dce7e2); border-radius: 18px; background: var(--bg-surface, #fff); }
	.heading-copy { display: flex; align-items: center; gap: 18px; min-width: 0; }
	.heading-icon { display: grid; place-items: center; flex: none; width: 48px; height: 48px; border-radius: 14px; color: var(--au-primary-strong, #08745b); background: var(--bg-base, #eef6f2); }
	.eyebrow { display: inline-block; color: var(--au-primary-strong, #08745b); font-size: .71rem; font-weight: 800; letter-spacing: .09em; }
	.page-heading h1 { margin: 4px 0 3px; font: 800 clamp(1.55rem, 2.4vw, 2rem)/1.15 var(--font-display, inherit); letter-spacing: -.03em; }
	.page-heading p, .list-toolbar p { margin: 0; color: var(--text-muted, #60736d); font-size: .88rem; line-height: 1.45; }
	.refresh { display: inline-flex; align-items: center; justify-content: center; gap: 8px; flex: none; border: 1px solid var(--border-default, #dce7e2); border-radius: 10px; background: var(--bg-surface, #fff); color: var(--text-primary, #19352f); padding: 10px 14px; font: inherit; font-size: .85rem; font-weight: 750; cursor: pointer; }
	.refresh:hover { border-color: var(--au-primary-strong, #08745b); color: var(--au-primary-strong, #08745b); }
	.refresh:disabled, .submit:disabled { opacity: .55; cursor: not-allowed; }
	.spinning { animation: spin 1s linear infinite; } @keyframes spin { to { transform: rotate(360deg); } }
	.list-toolbar { display: flex; align-items: end; justify-content: space-between; gap: 16px; margin: 0 0 11px; }
	.list-toolbar h2 { margin: 2px 0; font: 800 1.2rem/1.25 var(--font-display, inherit); }
	.toolbar-actions { display: flex; align-items: end; gap: 10px; }
	.activity-search { display: flex; align-items: center; gap: 8px; min-width: 260px; height: 39px; padding: 0 11px; border: 1px solid var(--border-default, #dce7e2); border-radius: 10px; background: var(--bg-surface, #fff); color: var(--text-muted, #60736d); }
	.activity-search:focus-within { border-color: var(--au-primary-strong, #08745b); }
	.activity-search input { width: 100%; min-width: 0; border: 0; outline: 0; background: transparent; color: var(--text-primary, #19352f); font: inherit; font-size: .82rem; }
	.filter { display: grid; gap: 3px; color: var(--text-muted, #60736d); font-size: .71rem; font-weight: 700; }
	.filter select { min-width: 145px; height: 39px; padding: 0 10px; border: 1px solid var(--border-default, #dce7e2); border-radius: 10px; background: var(--bg-surface, #fff); color: var(--text-primary, #19352f); font: inherit; font-size: .82rem; }
	.activity-list { display: grid; gap: 9px; }
	.activity-item { overflow: hidden; border: 1px solid var(--border-default, #dce7e2); border-radius: 14px; background: var(--bg-surface, #fff); }
	.activity-item.expanded { border-color: #9dcbb9; box-shadow: 0 6px 20px #19352f0d; }
	.activity-row { display: grid; width: 100%; grid-template-columns: 24px minmax(220px, 1fr) minmax(155px, 205px) auto auto; align-items: center; gap: 14px; padding: 15px 18px; border: 0; background: transparent; color: inherit; text-align: left; font: inherit; cursor: pointer; }
	.activity-row:hover { background: var(--bg-base, #f7faf8); }
	.row-chevron { display: grid; place-items: center; color: var(--text-muted, #60736d); transform: rotate(-90deg); transition: transform .16s; }
	.row-chevron.rotated { transform: rotate(0); }
	.row-main { display: grid; gap: 3px; min-width: 0; }
	.row-code { color: var(--au-primary-strong, #08745b); font-size: .73rem; font-weight: 800; letter-spacing: .04em; }
	.row-code span { color: var(--text-muted, #60736d); font-weight: 600; }
	.row-main strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: .91rem; }
	.row-document { overflow: hidden; color: var(--text-muted, #60736d); font-size: .79rem; text-overflow: ellipsis; white-space: nowrap; }
	.row-period { display: grid; gap: 3px; min-width: 0; }
	.row-period strong { font-size: .85rem; }
	.row-period small { display: flex; align-items: center; gap: 5px; color: var(--text-muted, #60736d); font-size: .73rem; }
	.badge { justify-self: start; border-radius: 999px; padding: 6px 9px; background: #edf2ef; color: #476155; font-size: .72rem; font-weight: 800; white-space: nowrap; }
	.badge.pendiente, .badge.solicitada { background: #fff4dc; color: #8b6011; }
	.badge.requiere_ajuste { background: #fff0e5; color: #a34b0d; }
	.badge.recibida { background: #e8f1ff; color: #325b95; }
	.badge.aprobada, .badge.no_aplica { background: #e5f5eb; color: #246646; }
	.row-action { display: inline-flex; align-items: center; gap: 6px; justify-self: end; color: var(--au-primary-strong, #08745b); font-size: .78rem; font-weight: 800; white-space: nowrap; }
	.activity-detail { display: grid; gap: 14px; padding: 18px 22px 20px 56px; border-top: 1px solid var(--border-default, #dce7e2); background: var(--bg-base, #f8fbf9); }
	.detail-meta { display: flex; flex-wrap: wrap; gap: 8px; }
	.detail-meta span { display: inline-flex; align-items: center; gap: 5px; padding: 5px 8px; border-radius: 7px; background: #eaf2ed; color: var(--text-secondary, #526b60); font-size: .74rem; }
	.requirement, .instructions, .files { margin: 0; padding: 13px 15px; border: 1px solid var(--border-default, #dce7e2); border-radius: 10px; background: var(--bg-surface, #fff); color: var(--text-secondary, #526b60); font-size: .83rem; line-height: 1.5; }
	.requirement { display: grid; gap: 7px; }.requirement>strong, .files>strong { color: var(--text-primary, #19352f); font-size: .82rem; }
	.requirement-scope { display: grid; gap: 4px; }.requirement-scope>span { font-weight: 700; }.requirement-scope small { color: var(--text-muted, #60736d); }.requirement-scope ul { margin: 0; padding-left: 20px; }
	.files { display: grid; gap: 5px; }.files>strong { display: flex; align-items: center; gap: 6px; }
	.file-entry { display: flex; width: fit-content; max-width: 100%; align-items: center; gap: 8px; min-width: 0; border-top: 1px solid var(--border-default, #dce7e2); }
	.file { display: flex; flex: 0 1 auto; min-width: 0; max-width: 100%; align-items: center; justify-content: flex-start; gap: 8px; padding: 8px 4px; border: 0; background: transparent; text-align: left; color: var(--au-primary-strong, #08745b); font: inherit; font-size: .8rem; cursor: pointer; }
	.file span { display: flex; align-items: center; gap: 6px; min-width: 0; overflow-wrap: anywhere; }.file small { flex: none; color: var(--text-muted, #60736d); white-space: nowrap; }
	.remove-file { flex: none; padding: 6px 9px; border: 1px solid #f0c6c0; border-radius: 7px; background: #fff7f5; color: #a63b2e; font: inherit; font-size: .73rem; font-weight: 750; cursor: pointer; }
	.remove-file:hover:not(:disabled) { border-color: #d9867a; background: #ffefec; }
	.remove-file:disabled { opacity: .5; cursor: not-allowed; }
	.upload-panel { display: grid; gap: 12px; padding: 16px; border: 1px solid var(--border-default, #dce7e2); border-radius: 12px; background: var(--bg-surface, #fff); }
	.upload-heading { display: flex; align-items: start; justify-content: space-between; gap: 14px; }.upload-heading strong { font-size: .9rem; }.upload-heading p { margin: 3px 0 0; color: var(--text-muted, #60736d); font-size: .79rem; }.upload-heading>span { color: var(--text-muted, #60736d); font-size: .73rem; white-space: nowrap; }
	.dropzone { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px; min-height: 142px; padding: 18px; border: 1.5px dashed #9ebfaf; border-radius: 12px; background: var(--bg-base, #f8fbf9); text-align: center; cursor: pointer; }
	.dropzone:hover, .dropzone:focus-within { border-color: var(--au-primary-strong, #08745b); background: #f0f8f3; }
	.upload-icon { display: grid; place-items: center; width: 35px; height: 35px; margin-bottom: 3px; border-radius: 9px; background: #e4f2e9; color: var(--au-primary-strong, #08745b); }
	.dropzone>strong { font-size: .83rem; }.dropzone>small { color: var(--text-muted, #60736d); font-size: .74rem; }.dropzone input { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); }
	.choose-files { margin-top: 5px; padding: 7px 11px; border: 1px solid #c4dacc; border-radius: 8px; background: #fff; color: var(--au-primary-strong, #08745b); font-size: .77rem; font-weight: 800; }
	.selected-files { display: grid; gap: 6px; }.selected-files>strong { font-size: .8rem; }.selected-file { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border: 1px solid var(--border-default, #dce7e2); border-radius: 8px; background: #fff; font-size: .8rem; }.selected-file>span { display: grid; min-width: 0; flex: 1; overflow-wrap: anywhere; }.selected-file small { color: var(--text-muted, #60736d); font-size: .72rem; }.selected-file button { border: 0; background: transparent; color: #a34b0d; cursor: pointer; }
	.observation { display: grid; gap: 6px; font-size: .81rem; font-weight: 700; }.observation>span { display: inline; color: var(--text-muted, #60736d); font-weight: 400; }.observation textarea { width: 100%; resize: vertical; padding: 10px; border: 1px solid var(--border-default, #dce7e2); border-radius: 8px; font: inherit; font-size: .83rem; }
	.upload-actions { display: flex; align-items: center; gap: 12px; }.submit { border: 0; border-radius: 9px; padding: 10px 15px; background: var(--au-primary-strong, #08745b); color: white; font: inherit; font-size: .82rem; font-weight: 800; cursor: pointer; }.upload-actions>span { color: var(--text-muted, #60736d); font-size: .75rem; }
	.notice { margin: 0; color: #45647c; font-size: .84rem; }.notice.success { color: #246646; }.offline-note { margin: 0; color: #975d00; font-size: .8rem; }
	.empty { padding: 30px; border: 1px dashed var(--border-default, #dce7e2); border-radius: 13px; background: var(--bg-surface, #fff); text-align: center; color: var(--text-muted, #60736d); }.empty.error { color: #9b3d36; }.empty button { display: block; margin: 10px auto 0; border: 0; background: transparent; color: var(--au-primary-strong, #08745b); font: inherit; font-weight: 800; cursor: pointer; }
	@media (max-width: 950px) { .activity-row { grid-template-columns: 20px minmax(0,1fr) auto; gap: 10px; }.row-period { grid-column: 2; grid-row: 2; }.badge { grid-column: 3; grid-row: 1; }.row-action { grid-column: 3; grid-row: 2; }.activity-detail { padding-left: 22px; } }
	@media (max-width: 680px) { .activities { padding: 14px; }.page-heading { align-items: start; padding: 17px; }.heading-copy { align-items: start; gap: 12px; }.heading-icon { width: 39px; height: 39px; }.page-heading h1 { font-size: 1.5rem; }.refresh { padding: 9px; font-size: 0; }.refresh svg { width: 18px; height: 18px; }.list-toolbar { align-items: stretch; flex-direction: column; }.toolbar-actions { align-items: stretch; }.activity-search { flex: 1; min-width: 0; }.filter span { display: none; }.filter select { min-width: 124px; }.activity-row { grid-template-columns: 18px minmax(0,1fr); padding: 12px; }.row-main strong, .row-document { white-space: normal; }.badge, .row-action, .row-period { grid-column: 2; grid-row: auto; justify-self: start; }.activity-detail { padding: 14px; }.upload-heading { flex-direction: column; }.upload-heading>span { white-space: normal; }.upload-actions { align-items: start; flex-direction: column; } }
	@media (max-width: 430px) { .page-heading { flex-wrap: wrap; }.refresh { margin-left: 51px; font-size: .78rem; }.toolbar-actions { flex-direction: column; }.filter select { width: 100%; } }
</style>
