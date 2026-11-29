<script lang="ts">
	import { onMount } from 'svelte';
	import { hseqApi } from '$lib/api/hseq';
	import { toast } from '$lib/stores/toast';
	import { CalendarDays, Check, ClipboardList, FileCheck2, FilePlus2, RefreshCw, Search, ShieldCheck, UsersRound } from 'lucide-svelte';

	type Section = 'generalidades' | 'requisitos' | 'evidencias' | 'indicadores' | 'cronograma';
	const sections: { id: Section; label: string; icon: typeof ShieldCheck }[] = [
		{ id: 'generalidades', label: 'Generalidades', icon: ShieldCheck },
		{ id: 'requisitos', label: 'Requisitos', icon: ClipboardList },
		{ id: 'evidencias', label: 'Evidencias', icon: FileCheck2 },
		{ id: 'indicadores', label: 'Indicadores', icon: RefreshCw },
		{ id: 'cronograma', label: 'Cronograma', icon: CalendarDays }
	];
	let section = $state<Section>('generalidades');
	let vigencia = $state(new Date().getFullYear());
	let mes = $state(new Date().getMonth() + 1);
	let cargando = $state(true);
	let guardando = $state(false);
	let error = $state('');
	let perfil = $state<Record<string, string>>({
		empresa: '', nit: '', representante_legal: '', sede_principal: '', responsable_hseq: '',
		correo_contacto: '', telefono_contacto: '', direccion: '', ciudad: ''
	});
	let requisitos = $state<any[]>([]);
	let evidencias = $state<any[]>([]);
	let ocurrenciasPlan = $state<any[]>([]);
	let indicadores = $state<any[]>([]);
	let cronograma = $state<any[]>([]);
	let historial = $state<any[]>([]);
	let responsables = $state<{ usuarios: any[]; conductores: any[] }>({ usuarios: [], conductores: [] });
	let busquedaRequisitos = $state('');
	let busquedaIndicadores = $state('');
	let formRequisito = $state({ nombre: '', numeral: '', elemento: '', descripcion: '', frecuencia: '' });
	let formEvidencia = $state({ actividad: '', fecha_ejecucion: fechaHoyBogota(), sede: '', responsable: '', codigo_formato: '', descripcion: '', ocurrencia_id: '' });
	let requisitosElegidos = $state<string[]>([]);
	let archivosSeleccionados = $state<File[]>([]);
	let inputArchivos = $state<HTMLInputElement | undefined>(undefined);
	let revision = $state<Record<string, string>>({});
	let drafts = $state<Record<string, { numerador: string; denominador: string; observacion: string; estado: string; evidencia_ids: string[] }>>({});
	let formActividad = $state({ actividad: '', programa: 'HSEQ / PESV', fecha_programada: fechaHoyBogota(), repetir_hasta: '', periodicidad: 'UNICA', responsable_usuario_id: '', responsable: '', sede: '' });
	let filtroEstado = $state('TODAS');
	let filtroEstadoEvidencia = $state('TODAS');

	const meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
	function fechaHoyBogota() {
		const partes = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
		const parte = (tipo: string) => partes.find((item) => item.type === tipo)?.value ?? '01';
		return `${parte('year')}-${parte('month')}-${parte('day')}`;
	}
	const requisitosFiltrados = $derived(requisitos.filter((item) => `${item.codigo} ${item.numeral ?? ''} ${item.nombre} ${item.descripcion ?? ''}`.toLocaleLowerCase('es').includes(busquedaRequisitos.toLocaleLowerCase('es'))));
	const indicadoresFiltrados = $derived(indicadores.filter((item) => `${item.codigo} ${item.programa} ${item.nombre}`.toLocaleLowerCase('es').includes(busquedaIndicadores.toLocaleLowerCase('es'))));
	const evidenciasFiltradas = $derived(evidencias.filter((item) => filtroEstadoEvidencia === 'TODAS' || item.estado === filtroEstadoEvidencia));
	const agendaFiltrada = $derived(cronograma.filter((item) => filtroEstado === 'TODAS' || item.estado === filtroEstado));
	const fechaHumana = (value: string | Date) => new Date(value).toLocaleDateString('es-CO', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
	const bytesHumano = (value: number) => value < 1024 * 1024 ? `${Math.ceil(value / 1024)} KB` : `${(value / (1024 * 1024)).toFixed(1)} MB`;

	async function cargar() {
		cargando = true;
		error = '';
		try {
			const [perfilData, requisitosData, evidenciasData, indicadoresData, agendaData, responsablesData, ocurrenciasData, historialData] = await Promise.all([
				hseqApi.generalidades(), hseqApi.requisitos(), hseqApi.evidencias(vigencia),
				hseqApi.indicadores(vigencia), hseqApi.cronograma(vigencia), hseqApi.responsables(), hseqApi.ocurrenciasPlan(vigencia), hseqApi.auditoria(vigencia)
			]);
			perfil = { ...perfil, ...(perfilData?.datos ?? {}) };
			requisitos = requisitosData;
			evidencias = evidenciasData;
			indicadores = indicadoresData;
			cronograma = agendaData;
			responsables = responsablesData;
			ocurrenciasPlan = ocurrenciasData;
			historial = historialData;
			prepararBorradores(indicadoresData);
		} catch (cause) {
			error = cause instanceof Error ? cause.message : 'No se pudo cargar el centro HSEQ.';
		} finally {
			cargando = false;
		}
	}

	function prepararBorradores(data = indicadores) {
		const siguientes: typeof drafts = {};
		for (const item of data) {
			const valor = item.valores?.find((entry: any) => entry.mes === mes);
			siguientes[item.codigo] = {
				numerador: valor?.numerador == null ? '' : String(valor.numerador),
				denominador: valor?.denominador == null ? '' : String(valor.denominador),
				observacion: valor?.observacion ?? '', estado: valor?.estado ?? 'REGISTRADO',
				evidencia_ids: (valor?.evidencias ?? []).map((link: any) => link.evidencia_id)
			};
		}
		drafts = siguientes;
	}

	onMount(() => { void cargar(); });

	async function guardarPerfil() {
		guardando = true;
		try { await hseqApi.guardarGeneralidades(perfil); toast.success('Generalidades guardadas.'); }
		catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudo guardar el perfil.'); }
		finally { guardando = false; }
	}

	async function crearRequisito() {
		if (!formRequisito.nombre.trim()) return;
		guardando = true;
		try {
			await hseqApi.crearRequisito({ ...formRequisito, evidencias_esperadas: [] });
			formRequisito = { nombre: '', numeral: '', elemento: '', descripcion: '', frecuencia: '' };
			requisitos = await hseqApi.requisitos();
			toast.success('Requisito agregado al catálogo de esta empresa.');
		} catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudo crear el requisito.'); }
		finally { guardando = false; }
	}

	async function crearEvidencia() {
		if (!formEvidencia.actividad.trim()) return;
		const archivoGrande = archivosSeleccionados.find((file) => file.size > 50 * 1024 * 1024);
		if (archivoGrande) { toast.error(`${archivoGrande.name}: el límite es 50 MB por archivo.`); return; }
		guardando = true;
		try {
			const evidencia = await hseqApi.crearEvidencia({ ...formEvidencia, vigencia, requisito_ids: requisitosElegidos });
			const fallidos: string[] = [];
			for (const file of archivosSeleccionados) { try { await hseqApi.subirArchivo(evidencia.id, file); } catch { fallidos.push(file.name); } }
			formEvidencia = { actividad: '', fecha_ejecucion: fechaHoyBogota(), sede: '', responsable: '', codigo_formato: '', descripcion: '', ocurrencia_id: '' };
			requisitosElegidos = [];
			archivosSeleccionados = [];
			if (inputArchivos) inputArchivos.value = '';
			evidencias = await hseqApi.evidencias(vigencia);
			if (fallidos.length) toast.error(`La ficha quedó guardada; no se cargaron: ${fallidos.join(', ')}. Usa “Agregar archivo” para reintentar.`);
			else toast.success('Evidencia guardada y archivos verificados.');
		} catch (cause) {
			toast.error(cause instanceof Error ? cause.message : 'No se pudo guardar la evidencia.');
			evidencias = await hseqApi.evidencias(vigencia).catch(() => evidencias);
		} finally { guardando = false; }
	}

	async function anexarArchivos(evidenciaId: string, event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const archivos = Array.from(input.files ?? []);
		const grande = archivos.find((file) => file.size > 50 * 1024 * 1024);
		if (grande) { toast.error(`${grande.name}: el límite es 50 MB por archivo.`); input.value = ''; return; }
		if (!archivos.length) return;
		guardando = true;
		const fallidos: string[] = [];
		try {
			for (const file of archivos) { try { await hseqApi.subirArchivo(evidenciaId, file); } catch { fallidos.push(file.name); } }
			evidencias = await hseqApi.evidencias(vigencia);
			if (fallidos.length) toast.error(`No se cargaron: ${fallidos.join(', ')}.`);
			else toast.success('Archivos adjuntos y verificados.');
		} finally { input.value = ''; guardando = false; }
	}

	async function revisar(item: any, estado: 'APROBADA' | 'REQUIERE_AJUSTE') {
		try {
			await hseqApi.revisarEvidencia(item.id, estado, revision[item.id] ?? '');
			evidencias = await hseqApi.evidencias(vigencia);
			toast.success(estado === 'APROBADA' ? 'Evidencia aprobada.' : 'Se registró el ajuste solicitado.');
		} catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudo revisar la evidencia.'); }
	}

	async function guardarIndicador(item: any) {
		const draft = drafts[item.codigo];
		if (!draft) return;
		try {
			await hseqApi.guardarValor(item.codigo, vigencia, mes, { ...draft, numerador: draft.numerador, denominador: draft.denominador });
			indicadores = await hseqApi.indicadores(vigencia);
			prepararBorradores();
			toast.success('Valor mensual guardado.');
		} catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudo guardar el indicador.'); }
	}

	async function crearActividad() {
		if (!formActividad.actividad.trim()) return;
		guardando = true;
		try {
			const asignaciones = formActividad.responsable_usuario_id ? [{ destinatario_tipo: 'ADMIN', destinatario_id: formActividad.responsable_usuario_id, rol: 'RESPONSABLE' }] : [];
			await hseqApi.crearActividad({ ...formActividad, responsable: formActividad.responsable || responsables.usuarios.find((u) => u.id === formActividad.responsable_usuario_id)?.nombre || '', asignaciones });
			formActividad = { ...formActividad, actividad: '', responsable: '', fecha_programada: fechaHoyBogota() };
			cronograma = await hseqApi.cronograma(vigencia);
			toast.success('Actividad programada. Se notificó al responsable seleccionado.');
		} catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudo programar la actividad.'); }
		finally { guardando = false; }
	}

	async function completarActividad(item: any) {
		try { await hseqApi.actualizarActividad(item.id, { estado: 'EJECUTADA' }); cronograma = await hseqApi.cronograma(vigencia); toast.success('Actividad marcada como ejecutada.'); }
		catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudo actualizar la actividad.'); }
	}

	function seleccionarRequisitos(event: Event) {
		requisitosElegidos = Array.from((event.currentTarget as HTMLSelectElement).selectedOptions, (option) => option.value);
	}
	function seleccionarEvidencias(draft: { evidencia_ids: string[] }, event: Event) {
		draft.evidencia_ids = Array.from((event.currentTarget as HTMLSelectElement).selectedOptions, (option) => option.value);
	}
	function seleccionarArchivos(event: Event) {
		archivosSeleccionados = Array.from((event.currentTarget as HTMLInputElement).files ?? []);
	}
	function mensajeSeguimiento(item: any) {
		return `Hola, comparto seguimiento a la actividad HSEQ/PESV “${item.actividad}”, programada para ${fechaHumana(item.fecha_programada)}. ¿Me confirmas su estado?`;
	}

	async function abrirSoporteAnterior(id: string) {
		try { await hseqApi.descargarSoporteAnterior(id); }
		catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudo abrir el soporte anterior.'); }
	}
</script>

<svelte:head><title>Centro HSEQ / PESV</title></svelte:head>

<main class="hseq-workspace">
	<header class="hero">
		<div class="hero-mark"><ShieldCheck size={22} /></div>
		<div class="hero-copy">
			<p class="eyebrow">SISTEMA INTEGRADO · HSEQ / PESV</p>
			<h1>Centro de evidencias</h1>
			<p>Organiza requisitos, soportes, indicadores y actividades para el ciclo {vigencia}.</p>
		</div>
		<div class="year-control"><label for="year">Vigencia</label><input id="year" type="number" min="2000" max="2200" bind:value={vigencia} onchange={() => cargar()} /></div>
	</header>

	<nav class="section-nav" aria-label="Secciones HSEQ">
		{#each sections as item (item.id)}
			<button class:active={section === item.id} onclick={() => section = item.id}><item.icon size={16} />{item.label}</button>
		{/each}
	</nav>

	{#if cargando}
		<div class="loading"><span class="spinner"></span>Cargando el centro HSEQ…</div>
	{:else if error}
		<div class="notice error"><strong>No se pudo cargar el espacio.</strong><span>{error}</span><button class="button secondary" onclick={() => cargar()}>Reintentar</button></div>
	{:else}
		{#if section === 'generalidades'}
			<section class="intro-row"><div><p class="eyebrow">PERFIL DE LA EMPRESA</p><h2>Generalidades</h2><p>Completa los datos base que contextualizan el sistema HSEQ/PESV de esta empresa.</p></div><span class="private-pill"><ShieldCheck size={15} /> Datos separados por empresa</span></section>
			<section class="card form-grid">
				<label>Empresa<input bind:value={perfil.empresa} placeholder="Razón social" /></label>
				<label>NIT<input bind:value={perfil.nit} placeholder="Sin puntos ni dígito de verificación" /></label>
				<label>Representante legal<input bind:value={perfil.representante_legal} /></label>
				<label>Responsable HSEQ/PESV<input bind:value={perfil.responsable_hseq} /></label>
				<label>Sede principal<input bind:value={perfil.sede_principal} /></label>
				<label>Dirección<input bind:value={perfil.direccion} /></label>
				<label>Ciudad<input bind:value={perfil.ciudad} /></label>
				<label>Correo de contacto<input type="email" bind:value={perfil.correo_contacto} /></label>
				<label>Teléfono de contacto<input type="tel" bind:value={perfil.telefono_contacto} /></label>
				<div class="form-actions"><button class="button primary" disabled={guardando} onclick={guardarPerfil}>{guardando ? 'Guardando…' : 'Guardar generalidades'}</button><span>Los cambios quedan registrados en la bitácora.</span></div>
			</section>
			<div class="note"><strong>Separación de información</strong><p>Los requisitos y las fichas de indicadores son un catálogo común. Los datos de la empresa, sus registros y sus archivos privados se guardan en la instalación correspondiente.</p></div>
		{:else if section === 'requisitos'}
			<section class="intro-row"><div><p class="eyebrow">CATÁLOGO NORMATIVO</p><h2>Requisitos</h2><p>{requisitos.length} requisitos cargados para relacionarlos con evidencias.</p></div><div class="search-box"><Search size={16} /><input aria-label="Buscar requisito" bind:value={busquedaRequisitos} placeholder="Buscar código o requisito" /></div></section>
			<section class="card catalog-list">
				{#each requisitosFiltrados as item (item.codigo)}
					<article class="catalog-row"><div class="catalog-index"><span>{item.elemento || 'HSEQ'}</span><strong>{item.numeral || item.codigo}</strong></div><div class="catalog-body"><h3>{item.nombre}</h3><p>{item.descripcion}</p><div class="tags">{#if item.frecuencia}<span>{item.frecuencia}</span>{/if}{#if item.personalizado}<span class="custom-tag">Propio de la empresa</span>{/if}{#each Object.entries(item.normas ?? {}) as [key, value]}<span>{key}: {value}</span>{/each}</div></div></article>
				{:else}<p class="empty">No hay requisitos que coincidan con la búsqueda.</p>{/each}
			</section>
			<section class="card compact-form"><div><p class="eyebrow">AMPLIACIÓN LOCAL</p><h3>Agregar requisito propio</h3><p>Este requisito se añadirá solo al catálogo de esta empresa.</p></div><div class="form-grid"><label>Nombre<input bind:value={formRequisito.nombre} /></label><label>Numeral<input bind:value={formRequisito.numeral} /></label><label>Elemento<input bind:value={formRequisito.elemento} /></label><label>Frecuencia<input bind:value={formRequisito.frecuencia} placeholder="Anual, trimestral…" /></label><label class="wide">Descripción<textarea rows="3" bind:value={formRequisito.descripcion}></textarea></label><div class="form-actions"><button class="button primary" disabled={guardando || !formRequisito.nombre.trim()} onclick={crearRequisito}>Agregar requisito</button></div></div></section>
		{:else if section === 'evidencias'}
			<section class="intro-row"><div><p class="eyebrow">SOPORTES DOCUMENTALES</p><h2>Evidencias</h2><p>Archivos privados descargables, vinculados a requisitos y sujetos a revisión.</p></div><select aria-label="Filtrar evidencias" bind:value={filtroEstadoEvidencia}><option value="TODAS">Todos los estados</option><option value="CARGADA">Pendientes de revisión</option><option value="APROBADA">Aprobadas</option><option value="REQUIERE_AJUSTE">Requieren ajustes</option></select></section>
			<section class="card compact-form"><div><p class="eyebrow">NUEVA EVIDENCIA · {vigencia}</p><h3>Registrar actividad y adjuntar soportes</h3><p>Se acepta cualquier formato de archivo, hasta 50 MB por archivo.</p></div><div class="form-grid"><label class="wide">Actividad o evidencia<input bind:value={formEvidencia.actividad} placeholder="Ej. Divulgación de la política HSEQ" /></label><label>Fecha de ejecución<input type="date" bind:value={formEvidencia.fecha_ejecucion} /></label><label>Sede<input bind:value={formEvidencia.sede} /></label><label>Responsable<input bind:value={formEvidencia.responsable} /></label><label>Código de formato<input bind:value={formEvidencia.codigo_formato} /></label><label class="wide">Descripción<textarea rows="2" bind:value={formEvidencia.descripcion}></textarea></label><label class="wide">Relacionar con ocurrencia del plan anual<select bind:value={formEvidencia.ocurrencia_id}><option value="">Sin relación con el plan anual</option>{#each ocurrenciasPlan as ocurrencia (ocurrencia.id)}<option value={ocurrencia.id}>{meses[ocurrencia.mes - 1]} · {ocurrencia.actividad.actividad}</option>{/each}</select><small>Los soportes anteriores del plan se conservan y siguen descargables debajo.</small></label><label class="wide">Requisitos relacionados<select multiple size="5" onchange={seleccionarRequisitos}>{#each requisitos as item (item.codigo)}<option value={item.id}>{item.codigo} · {item.nombre}</option>{/each}</select><small>Usa Ctrl/Cmd para elegir varios requisitos.</small></label><label class="wide upload-drop"><FilePlus2 size={18} /><span>Seleccionar archivos</span><input bind:this={inputArchivos} type="file" multiple onchange={seleccionarArchivos} /><small>Máximo 50 MB cada uno. No se genera vista previa.</small>{#if archivosSeleccionados.length}<span class="selected-files">{archivosSeleccionados.map((file) => `${file.name} (${bytesHumano(file.size)})`).join(' · ')}</span>{/if}</label><div class="form-actions"><button class="button primary" disabled={guardando || !formEvidencia.actividad.trim()} onclick={crearEvidencia}>{guardando ? 'Guardando y verificando…' : 'Guardar evidencia'}</button><span>Los archivos se cargan directamente al almacenamiento privado.</span></div></div></section>
			{#if ocurrenciasPlan.some((ocurrencia) => ocurrencia.evidencias_anteriores?.length)}
				<section class="card previous-evidence"><div><p class="eyebrow">HISTORIAL CONSERVADO</p><h3>Soportes del plan anual</h3><p>Los archivos cargados en el plan siguen en su almacenamiento original y se pueden descargar aquí.</p></div>
					{#each ocurrenciasPlan.filter((ocurrencia) => ocurrencia.evidencias_anteriores?.length) as ocurrencia (ocurrencia.id)}
						<div class="previous-group"><strong>{ocurrencia.actividad.actividad} · {fechaHumana(ocurrencia.fecha_vencimiento)}</strong>{#each ocurrencia.evidencias_anteriores as file (file.id)}<button class="history-file" onclick={() => abrirSoporteAnterior(file.id)}><FileCheck2 size={15} />{file.nombre_archivo}<small>{bytesHumano(file.tamano_bytes)}</small></button>{/each}</div>
					{/each}
				</section>
			{/if}
			<div class="evidence-list">
				{#each evidenciasFiltradas as item (item.id)}
					<article class="card evidence-card"><div class="evidence-top"><div><span class="status" class:approved={item.estado === 'APROBADA'} class:needs-fix={item.estado === 'REQUIERE_AJUSTE'}>{item.estado === 'APROBADA' ? 'Aprobada' : item.estado === 'REQUIERE_AJUSTE' ? 'Requiere ajustes' : 'Por revisar'}</span><h3>{item.actividad}</h3></div><time>{item.fecha_ejecucion ? fechaHumana(item.fecha_ejecucion) : fechaHumana(item.created_at)}</time></div><p>{item.descripcion || 'Sin descripción adicional.'}</p>{#if item.ocurrencia}<p class="linked-occurrence">Plan anual {item.ocurrencia.actividad.plan.anio} · {item.ocurrencia.actividad.actividad}</p>{/if}<div class="tags">{#each item.requisitos ?? [] as link (link.requisito_id)}<span>{link.requisito.codigo} · {link.requisito.nombre}</span>{/each}</div>{#if item.observacion_revision}<p class="review-note"><strong>Revisión:</strong> {item.observacion_revision}</p>{/if}<div class="file-list">{#each item.archivos ?? [] as file (file.id)}<div class="file-row"><span class="file-icon"><FileCheck2 size={16} /></span><div><strong>{file.nombre_archivo}</strong><small>{bytesHumano(file.tamano_bytes)} · {file.mime_type}</small></div><button class="text-button" onclick={() => hseqApi.descargarArchivo(file.id)}>Descargar</button></div>{/each}{#if !(item.archivos ?? []).length}<small>No hay archivos verificados adjuntos.</small>{/if}<label class="file-upload">Agregar archivo<input type="file" multiple aria-label="Adjuntar otro archivo a esta evidencia" onchange={(event) => anexarArchivos(item.id, event)} /></label></div>{#if item.estado !== 'APROBADA'}<div class="review-actions"><input bind:value={revision[item.id]} placeholder="Observación de revisión (opcional)" /><button class="button secondary" onclick={() => revisar(item, 'REQUIERE_AJUSTE')}>Solicitar ajuste</button><button class="button primary" onclick={() => revisar(item, 'APROBADA')}>Aprobar</button></div>{/if}</article>
				{:else}<div class="card empty">Aún no hay evidencias registradas para {vigencia}.</div>{/each}
			</div>
		{:else if section === 'indicadores'}
			<section class="intro-row"><div><p class="eyebrow">SEGUIMIENTO DEL DESEMPEÑO</p><h2>Indicadores</h2><p>Registra numerador y denominador por periodo, con estado independiente para “no aplica”.</p></div><div class="period-controls"><select aria-label="Mes del indicador" bind:value={mes} onchange={() => prepararBorradores()}>{#each meses as nombre, i}<option value={i + 1}>{nombre}</option>{/each}</select><div class="search-box"><Search size={16} /><input aria-label="Buscar indicador" bind:value={busquedaIndicadores} placeholder="Buscar indicador" /></div></div></section>
			<section class="indicator-list">
				{#each indicadoresFiltrados as item (item.codigo)}
					{@const draft = drafts[item.codigo]}
					<article class="card indicator-card">
						<div class="indicator-heading"><span class="indicator-code">{item.codigo}</span><span class="indicator-program">{item.programa}</span></div>
						<h3>{item.nombre}</h3>
						<div class="indicator-meta"><span>Frecuencia: {item.frecuencia || item.periodicidad || 'Sin definir'}</span><span>Meta: {item.meta ?? 'Sin meta'} {item.unidad ?? ''}</span><span>{item.direccion === 'down' ? 'Meta descendente' : 'Meta ascendente'}</span></div>
						<div class="month-chips">{#each item.valores ?? [] as valor (valor.id)}<span>{meses[valor.mes - 1]}: {valor.estado === 'NO_APLICA' ? 'No aplica' : `${valor.numerador ?? '—'} / ${valor.denominador ?? '—'}`}</span>{/each}{#if !(item.valores ?? []).length}<small>Sin registros mensuales en {vigencia}.</small>{/if}</div>
						{#if draft}<div class="indicator-fields"><label>Numerador<input type="number" step="any" bind:value={draft.numerador} /></label><label>Denominador<input type="number" step="any" bind:value={draft.denominador} /></label><label>Estado<select bind:value={draft.estado}><option value="REGISTRADO">Registrado</option><option value="NO_APLICA">No aplica</option><option value="PENDIENTE">Pendiente</option></select></label><label class="wide">Observación<input bind:value={draft.observacion} /></label><label class="wide">Evidencias relacionadas<select multiple size="3" onchange={(event) => seleccionarEvidencias(draft, event)}>{#each evidencias as evidencia (evidencia.id)}<option value={evidencia.id} selected={draft.evidencia_ids.includes(evidencia.id)}>{evidencia.actividad}</option>{/each}</select><small>Ctrl/Cmd permite relacionar varias evidencias aprobadas o pendientes.</small></label><button class="button primary" onclick={() => guardarIndicador(item)}>Guardar {meses[mes - 1]}</button></div>{/if}
					</article>
				{:else}<div class="card empty">No hay indicadores que coincidan.</div>{/each}
			</section>
		{:else}
			<section class="intro-row"><div><p class="eyebrow">PROGRAMACIÓN Y SEGUIMIENTO</p><h2>Cronograma e historial</h2><p>Planifica tareas puntuales o periódicas y conserva su estado de ejecución.</p></div><select aria-label="Filtrar cronograma" bind:value={filtroEstado}><option value="TODAS">Todas las actividades</option><option value="PROGRAMADA">Programadas</option><option value="EN_EJECUCION">En ejecución</option><option value="EJECUTADA">Ejecutadas</option><option value="CANCELADA">Canceladas</option></select></section>
			<section class="card compact-form"><div><p class="eyebrow">AGREGAR AL CRONOGRAMA</p><h3>Nueva actividad</h3><p>La persona asignada recibirá una notificación en la app.</p></div><div class="form-grid"><label class="wide">Actividad<input bind:value={formActividad.actividad} placeholder="Ej. Inspección trimestral de vehículos" /></label><label>Programa<input bind:value={formActividad.programa} /></label><label>Fecha<input type="date" bind:value={formActividad.fecha_programada} /></label><label>Periodicidad<select bind:value={formActividad.periodicidad}><option value="UNICA">Una vez</option><option value="MENSUAL">Mensual</option><option value="TRIMESTRAL">Trimestral</option><option value="SEMESTRAL">Semestral</option><option value="ANUAL">Anual</option></select></label>{#if formActividad.periodicidad !== 'UNICA'}<label>Repetir hasta<input type="date" bind:value={formActividad.repetir_hasta} /></label>{/if}<label>Responsable de la app<select bind:value={formActividad.responsable_usuario_id}><option value="">Sin asignación a usuario</option>{#each responsables.usuarios as user (user.id)}<option value={user.id}>{user.nombre} · {user.correo}</option>{/each}</select></label><label>Responsable / equipo<input bind:value={formActividad.responsable} placeholder="Nombre o equipo" /></label><label>Sede<input bind:value={formActividad.sede} /></label><div class="form-actions"><button class="button primary" disabled={guardando || !formActividad.actividad.trim() || (formActividad.periodicidad !== 'UNICA' && !formActividad.repetir_hasta)} onclick={crearActividad}>Programar actividad</button><span>Correo y WhatsApp quedan disponibles como enlaces manuales en cada actividad.</span></div></div></section>
			<div class="schedule-list">{#each agendaFiltrada as item (item.id)}<article class="card schedule-card"><div class="schedule-date"><strong>{new Date(item.fecha_programada).toLocaleDateString('es-CO', { day: '2-digit', timeZone: 'UTC' })}</strong><span>{new Date(item.fecha_programada).toLocaleDateString('es-CO', { month: 'short', timeZone: 'UTC' })}</span></div><div class="schedule-main"><div class="schedule-title"><h3>{item.actividad}</h3><span class="status" class:approved={item.estado === 'EJECUTADA'}>{item.estado.replaceAll('_', ' ')}</span></div><p>{item.programa || 'HSEQ / PESV'} · {item.responsable || 'Sin responsable'}{item.sede ? ` · ${item.sede}` : ''}</p>{#if item.observacion}<p>{item.observacion}</p>{/if}<div class="schedule-links">{#if perfil.correo_contacto}<a href={`mailto:${encodeURIComponent(perfil.correo_contacto)}?subject=${encodeURIComponent(`Seguimiento HSEQ: ${item.actividad}`)}&body=${encodeURIComponent(mensajeSeguimiento(item))}`}>Correo manual</a>{/if}{#if perfil.telefono_contacto}<a target="_blank" rel="noreferrer" href={`https://wa.me/${perfil.telefono_contacto.replace(/\D/g, '')}?text=${encodeURIComponent(mensajeSeguimiento(item))}`}>WhatsApp manual</a>{/if}</div></div>{#if item.estado !== 'EJECUTADA' && item.estado !== 'CANCELADA'}<button class="icon-button" aria-label="Marcar ejecutada" title="Marcar ejecutada" onclick={() => completarActividad(item)}><Check size={17} /></button>{/if}</article>{:else}<div class="card empty">No hay actividades en el cronograma de {vigencia}.</div>{/each}</div>
			<section class="history-log"><div><p class="eyebrow">TRAZABILIDAD</p><h3>Historial reciente</h3><p>Cambios de perfil, revisiones de evidencia y actualizaciones del cronograma.</p></div>{#each historial as cambio (cambio.id)}{@const resumen = cambio.despues?.actividad ?? cambio.despues?.estado ?? cambio.accion.replaceAll('_', ' ')}<article><span class="history-dot"></span><div><strong>{resumen}</strong><p>{cambio.entidad.replaceAll('_', ' ')} · {cambio.accion.replaceAll('_', ' ')} · {cambio.actor_nombre || 'Usuario'}</p></div><time>{fechaHumana(cambio.created_at)}</time></article>{:else}<p class="empty">Aún no hay cambios registrados en {vigencia}.</p>{/each}</section>
		{/if}
	{/if}
</main>

<style>
	.hseq-workspace { --ink:#1d2c26; --muted:#6d7b73; --line:#e2e9e4; --surface:#fff; --wash:#f4f8f5; --brand:#17815e; max-width:1440px; margin:0 auto; padding:1.35rem clamp(.8rem,2vw,1.6rem) 3rem; color:var(--ink); }
	.hero { display:flex; align-items:center; gap:1rem; padding:1.35rem 1.5rem; border:1px solid var(--line); border-radius:18px; background:linear-gradient(115deg,#f3faf6,#fff 60%); }
	.hero-mark { width:48px; height:48px; display:grid; place-items:center; border-radius:14px; color:var(--brand); background:#e1f2e9; flex:none; }
	.hero-copy { flex:1; }.eyebrow { color:var(--brand); font-weight:750; font-size:.68rem; letter-spacing:.11em; margin:0 0 .35rem; }.hero h1,.intro-row h2 { margin:0; font-size:1.45rem; letter-spacing:-.025em; }.hero-copy>p:last-child,.intro-row>div>p:last-child { margin:.4rem 0 0; color:var(--muted); font-size:.91rem; }
	.year-control { display:grid; gap:.35rem; min-width:115px; color:var(--muted); font-size:.74rem; font-weight:650; }.year-control input { font-weight:700; }
	.section-nav { display:flex; gap:.4rem; overflow-x:auto; padding:.75rem 0 1.05rem; }.section-nav button { display:flex; align-items:center; gap:.48rem; padding:.63rem .85rem; border:1px solid transparent; border-radius:10px; background:transparent; color:#596960; font-weight:650; white-space:nowrap; cursor:pointer; }.section-nav button:hover { background:var(--wash); }.section-nav button.active { color:#126c4b; background:#e7f5ed; border-color:#d1e9dc; }
	.intro-row { display:flex; align-items:flex-end; justify-content:space-between; gap:1rem; margin:.4rem 0 1rem; }.intro-row h2 { font-size:1.3rem; }.private-pill,.status { display:inline-flex; align-items:center; gap:.35rem; padding:.38rem .63rem; color:#427057; background:#edf7f0; border:1px solid #d8ebdd; border-radius:999px; font-size:.72rem; font-weight:700; white-space:nowrap; }.status { color:#875c18; background:#fff6e8; border-color:#f3e5c7; }.status.approved { color:#2a704a; background:#edf7f0; border-color:#d8ebdd; }.status.needs-fix { color:#9d4d3f; background:#fff0ed; border-color:#f5d9d3; }
	.card { background:var(--surface); border:1px solid var(--line); border-radius:14px; padding:1.1rem; box-shadow:0 2px 8px #233d2d08; }.form-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:1rem; }.form-grid label,.indicator-fields label { display:grid; gap:.4rem; color:#55645b; font-size:.77rem; font-weight:650; }.form-grid .wide,.indicator-fields .wide { grid-column:1/-1; }.form-grid input,.form-grid textarea,.form-grid select,.indicator-fields input,.indicator-fields select,.review-actions input,.year-control input,.period-controls select,.intro-row>select { width:100%; min-width:0; padding:.65rem .72rem; color:var(--ink); background:#fff; border:1px solid #d9e2dc; border-radius:9px; font:inherit; font-weight:450; }.form-grid textarea { resize:vertical; }.form-grid small { color:var(--muted); font-weight:450; }.form-actions { display:flex; align-items:center; gap:.8rem; flex-wrap:wrap; grid-column:1/-1; }.form-actions span { color:var(--muted); font-size:.75rem; }.button { display:inline-flex; align-items:center; justify-content:center; padding:.65rem .9rem; border:1px solid transparent; border-radius:9px; font:inherit; font-size:.78rem; font-weight:700; cursor:pointer; }.button:disabled { opacity:.55; cursor:wait; }.button.primary { color:#fff; background:#167a56; }.button.primary:hover { background:#106847; }.button.secondary { color:#3b5547; background:#fff; border-color:#d9e4dc; }.form-actions .button { min-width:180px; }
	.note { margin-top:1rem; padding:1rem 1.1rem; background:#f3f8f5; border-left:3px solid #73aa88; border-radius:8px; font-size:.81rem; }.note p { margin:.35rem 0 0; color:var(--muted); line-height:1.5; }
	.search-box { display:flex; align-items:center; gap:.45rem; min-width:min(100%,280px); padding:0 .7rem; border:1px solid var(--line); border-radius:9px; color:#829087; background:white; }.search-box input { width:100%; min-width:170px; padding:.65rem 0; border:0; outline:0; background:transparent; font:inherit; font-size:.78rem; }.catalog-list { padding:.25rem 1.1rem; }.catalog-row { display:grid; grid-template-columns:100px 1fr; gap:1rem; padding:1rem 0; border-bottom:1px solid #edf1ee; }.catalog-row:last-child { border:0; }.catalog-index { display:grid; align-content:start; gap:.2rem; color:var(--muted); font-size:.7rem; }.catalog-index strong { color:#3f6b52; }.catalog-body h3,.compact-form h3,.evidence-card h3,.indicator-card h3,.schedule-card h3 { margin:0; font-size:.96rem; }.catalog-body p,.compact-form>div>p:last-child { margin:.38rem 0; color:var(--muted); line-height:1.5; font-size:.81rem; }.tags { display:flex; flex-wrap:wrap; gap:.35rem; margin-top:.55rem; }.tags span { padding:.24rem .46rem; color:#596b60; background:#f2f6f3; border-radius:6px; font-size:.68rem; }.tags .custom-tag { color:#6e5799; background:#f4f0fb; }.compact-form { display:grid; grid-template-columns:220px 1fr; gap:1.3rem; margin-top:1rem; }.compact-form .form-grid { gap:.75rem; }.empty { color:var(--muted); text-align:center; padding:1.7rem; }
	.upload-drop { display:flex!important; flex-wrap:wrap; align-items:center; gap:.55rem!important; padding:.8rem; border:1px dashed #b9cfc0; border-radius:10px; color:#347151!important; background:#f8fbf9; }.upload-drop input { flex-basis:100%; padding:.35rem; }.upload-drop small { flex-basis:100%; }.selected-files { flex-basis:100%; color:#41584a; font-size:.72rem; overflow-wrap:anywhere; }.evidence-list,.indicator-list,.schedule-list { display:grid; gap:.75rem; margin-top:.8rem; }.evidence-card { padding:1rem 1.1rem; }.evidence-top,.schedule-title { display:flex; align-items:flex-start; justify-content:space-between; gap:1rem; }.evidence-top h3 { margin-top:.45rem; }.evidence-top time { color:var(--muted); font-size:.74rem; white-space:nowrap; }.evidence-card>p { color:var(--muted); font-size:.8rem; }.file-list { margin-top:.8rem; border-top:1px solid #edf1ee; }.file-row { display:flex; align-items:center; gap:.65rem; padding:.6rem 0; border-bottom:1px solid #edf1ee; }.file-icon { color:var(--brand); }.file-row>div { display:grid; gap:.16rem; flex:1; min-width:0; }.file-row strong { overflow:hidden; text-overflow:ellipsis; font-size:.78rem; }.file-row small { color:var(--muted); font-size:.68rem; }.text-button,.schedule-links a { border:0; color:#167a56; background:transparent; font-size:.74rem; font-weight:700; cursor:pointer; }.review-note { padding:.55rem .7rem; background:#f7f8f5; border-radius:7px; }.review-actions { display:flex; gap:.45rem; margin-top:.8rem; }.review-actions input { flex:1; }.period-controls { display:flex; align-items:center; gap:.55rem; }.period-controls select { width:auto; }.indicator-card { padding:1rem 1.1rem; }.indicator-heading { display:flex; gap:.5rem; align-items:center; margin-bottom:.5rem; }.indicator-code { padding:.25rem .45rem; color:#256846; background:#e9f4ed; border-radius:5px; font-size:.69rem; font-weight:750; }.indicator-program { color:var(--muted); font-size:.72rem; }.indicator-meta { display:flex; flex-wrap:wrap; gap:.35rem 1rem; color:var(--muted); font-size:.71rem; margin:.55rem 0; }.indicator-fields { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:.65rem; padding-top:.7rem; border-top:1px solid #edf1ee; }.indicator-fields .button { justify-self:start; }.schedule-card { display:flex; align-items:flex-start; gap:.85rem; }.schedule-date { display:grid; justify-items:center; min-width:48px; padding:.42rem; color:#286749; background:#edf7f0; border-radius:9px; }.schedule-date strong { font-size:1.15rem; }.schedule-date span { font-size:.68rem; text-transform:uppercase; }.schedule-main { flex:1; min-width:0; }.schedule-title { align-items:center; }.schedule-card p { margin:.35rem 0; color:var(--muted); font-size:.75rem; }.schedule-links { display:flex; gap:.7rem; margin-top:.55rem; }.schedule-links a { text-decoration:none; }.icon-button { display:grid; place-items:center; width:34px; height:34px; border:1px solid #dce9df; border-radius:9px; color:#237449; background:#f5faf6; cursor:pointer; }.notice { display:grid; gap:.5rem; padding:1rem; border:1px solid var(--line); border-radius:12px; }.notice.error { color:#8d3934; background:#fff8f7; border-color:#f0d5d1; }.notice span { font-size:.84rem; }.loading { display:flex; gap:.65rem; align-items:center; padding:2.3rem; color:var(--muted); }.spinner { width:16px; height:16px; border:2px solid #d9e9df; border-top-color:var(--brand); border-radius:50%; animation:spin .8s linear infinite; }@keyframes spin { to { transform:rotate(360deg); } }
	@media(max-width:760px) { .hero { align-items:flex-start; flex-wrap:wrap; padding:1rem; }.hero-copy { min-width:calc(100% - 70px); }.year-control { margin-left:60px; }.intro-row { align-items:stretch; flex-direction:column; }.intro-row>select,.search-box { width:100%; }.compact-form { grid-template-columns:1fr; gap:.5rem; }.form-grid,.indicator-fields { grid-template-columns:1fr; }.form-grid .wide,.indicator-fields .wide { grid-column:auto; }.catalog-row { grid-template-columns:70px 1fr; gap:.6rem; }.review-actions { flex-wrap:wrap; }.review-actions input { flex-basis:100%; }.period-controls { align-items:stretch; flex-direction:column; }.period-controls select { width:100%; }.schedule-card { gap:.55rem; padding:.75rem; }.schedule-title { align-items:flex-start; flex-direction:column; gap:.4rem; }.schedule-card .icon-button { align-self:center; }.file-row { align-items:flex-start; flex-wrap:wrap; }.text-button { margin-left:2rem; } }
	.month-chips { display:flex; flex-wrap:wrap; gap:.3rem; margin:.45rem 0 .65rem; }
	.month-chips span { padding:.22rem .4rem; color:#53685a; background:#f1f6f2; border-radius:5px; font-size:.66rem; }
	.month-chips small { color:var(--muted); font-size:.7rem; }
	.previous-evidence { display:grid; gap:.8rem; margin:.8rem 0; background:#fbfdfb; }
	.previous-evidence>div:first-child p:last-child { margin:.3rem 0 0; color:var(--muted); font-size:.77rem; }
	.previous-group { display:grid; gap:.35rem; padding-top:.65rem; border-top:1px solid var(--line); }
	.previous-group>strong { font-size:.8rem; }
	.history-file { display:flex; align-items:center; gap:.5rem; width:max-content; max-width:100%; padding:.35rem .5rem; border:0; color:#27704a; background:transparent; cursor:pointer; font:inherit; font-size:.75rem; }
	.history-file small { color:var(--muted); }
	.linked-occurrence { padding:.4rem .6rem; border-left:2px solid #7aa889; background:#f3f8f4; color:#486650!important; }
	.file-upload { display:flex; align-items:center; gap:.5rem; width:max-content; max-width:100%; margin:.45rem 0; color:#24734c; font-size:.73rem; font-weight:700; cursor:pointer; }
	.file-upload input { max-width:min(100%,300px); font-size:.68rem; font-weight:450; }
	.history-log { display:grid; gap:.55rem; margin-top:1.1rem; padding:1rem 1.1rem; border:1px solid var(--line); border-radius:14px; background:var(--surface); }
	.history-log>div:first-child p:last-child { margin:.3rem 0 .3rem; color:var(--muted); font-size:.75rem; }
	.history-log article { display:flex; align-items:flex-start; gap:.65rem; padding:.55rem 0; border-top:1px solid #edf1ee; }
	.history-dot { width:8px; height:8px; margin-top:.38rem; border-radius:50%; background:var(--brand); flex:none; }
	.history-log article>div { flex:1; }.history-log article strong { font-size:.78rem; }.history-log article p { margin:.22rem 0 0; color:var(--muted); font-size:.69rem; }.history-log time { color:var(--muted); font-size:.68rem; white-space:nowrap; }
</style>
