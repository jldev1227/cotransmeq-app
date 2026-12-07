<script lang="ts">
 import { notificacionesStore } from '$lib/stores/notificaciones';
 import { authStore } from '$lib/stores/auth';
 import { checkAccess } from '$lib/config/permissions';
 import HseqEntrega from '$lib/components/hseq/HseqEntrega.svelte';
 let nivelAcceso = $derived(checkAccess($authStore.user?.area, 'plan-trabajo', $authStore.user?.permisos_rutas, $authStore.user?.id).level);
 let puedeEditar = $derived(nivelAcceso === 'full');
 let puedeCargar = $derived(nivelAcceso === 'full' || nivelAcceso === 'limited');
 let editandoAsignacion = $state('');
 let evidenciaAbierta = $state('');
 let archivoGaleriaId = $state('');
 let archivosConVista = $state<Record<string, any[]>>({});
 const vistasEnCarga = new Set<string>();
 async function cargarVistasHistoria(group: { evidencias: any[] }) {
  await Promise.all(group.evidencias.filter((item) => item.archivos?.length && !archivosConVista[item.id] && !vistasEnCarga.has(item.id)).map(async (item) => {
   vistasEnCarga.add(item.id);
   try { const detail = await hseqApi.detalleEvidencia(item.id); archivosConVista = { ...archivosConVista, [item.id]: detail.archivos ?? [] }; }
   catch { /* El botón de galería permite reintentar con el detalle. */ }
   finally { vistasEnCarga.delete(item.id); }
  }));
 }
 let qRequisitoCargue = $state('');
 async function descargarCarpeta() { try { await hseqApi.descargarZip(vigencia); } catch (e) { toast.error(e instanceof Error ? e.message : 'No se pudo descargar la carpeta.'); } }

	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { CalendarDays, ChartNoAxesCombined, ClipboardCheck, ClipboardList, FileClock, FileUp, History, House, Mail, Search, ShieldCheck, UsersRound, Scale, Plus, Download, Check, ChevronRight, Building2, ArrowUpRight } from 'lucide-svelte';
	import { hseqApi } from '$lib/api/hseq';
	import { toast } from '$lib/stores/toast';

	type TabId = 'generalidades' | 'resumen' | 'requisitos' | 'asignaciones' | 'cronograma' | 'cargar' | 'registro' | 'indicadores' | 'encuestas' | 'divulgaciones' | 'normas';
	const tabs: { id: TabId; label: string; icon: typeof House }[] = [
		{ id: 'generalidades', label: 'Generalidades', icon: House },
		{ id: 'resumen', label: 'Resumen', icon: ChartNoAxesCombined },
		{ id: 'requisitos', label: 'Requisitos', icon: ClipboardList },
		{ id: 'asignaciones', label: 'Asignaciones', icon: UsersRound },
		{ id: 'cronograma', label: 'Cronograma', icon: CalendarDays },
		{ id: 'cargar', label: 'Cargue de evidencias', icon: FileUp },
		{ id: 'registro', label: 'Historial de evidencias', icon: History },
		{ id: 'indicadores', label: 'Indicadores', icon: ChartNoAxesCombined },
		{ id: 'encuestas', label: 'Encuestas', icon: ClipboardList },
		{ id: 'divulgaciones', label: 'Divulgaciones', icon: FileUp },
		{ id: 'normas', label: 'Análisis normativo', icon: Scale }
	];
	const periodos = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
	const frecuenciasAsignacion: Array<{ value: string; label: string }> = [
		{ value: 'UNICA', label: 'Única vez' }, { value: 'DIARIA', label: 'Diaria' }, { value: 'SEMANAL', label: 'Semanal' },
		{ value: 'QUINCENAL', label: 'Quincenal' }, { value: 'MENSUAL', label: 'Una vez al mes' }, { value: 'BIMESTRAL', label: 'Bimestral' },
		{ value: 'TRIMESTRAL', label: 'Trimestral' }, { value: 'SEMESTRAL', label: 'Semestral' }, { value: 'ANUAL', label: 'Anual' }
	];
	const resultados = [
		{ value: 'SIN_EVIDENCIA', label: 'Sin evidencia' },
		{ value: 'POR_REVISAR', label: 'Por revisar' },
		{ value: 'REQUIERE_AJUSTE', label: 'Requiere ajuste' },
		{ value: 'PARCIAL', label: 'Parcial' },
		{ value: 'CUMPLE', label: 'Cumple' },
		{ value: 'NO_APLICA', label: 'No aplica' }
	];
	const perfilInicial: Record<string, any> = {
		razon: '', nit: '', replegal: '', ciiu: '', actividad: 'Servicio público de transporte terrestre automotor especial de pasajeros.',
		habilitacion: '', domicilio: '', modalidades: [], radio: 'Nacional', directos: '', contratistas: '', aprendices: '', riesgo: '', arl: '', turnos: '',
		mision: '1', vprop: '', vvinc: '', vnoauto: '', conductores: '', clases: '', respel: '', mtto: 'No', lavado: 'No', combust: 'No',
		certificador: '', isovence: '', rucpct: '', rucfecha: '', clientes: '', exclusiones: '', respsst: '', formsst: '', licsst: '', liderpesv: ''
	};
	const camposPerfil = [
		{ grupo: 'Identificación y actividad', campos: [
			{ key: 'razon', label: 'Razón social' }, { key: 'nit', label: 'NIT' }, { key: 'replegal', label: 'Representante legal' },
			{ key: 'ciiu', label: 'Código CIIU principal' }, { key: 'actividad', label: 'Actividad económica y objeto', type: 'textarea' },
			{ key: 'habilitacion', label: 'Habilitación MinTransporte' }, { key: 'domicilio', label: 'Domicilio de habilitación' },
			{ key: 'modalidades', label: 'Modalidades de servicio', type: 'text' }, { key: 'radio', label: 'Radio de acción' }
		]},
		{ grupo: 'Personas, operación y vehículos', campos: [
			{ key: 'directos', label: 'Trabajadores directos' }, { key: 'contratistas', label: 'Contratistas y en misión' }, { key: 'aprendices', label: 'Aprendices y practicantes' },
			{ key: 'riesgo', label: 'Clase de riesgo ARL' }, { key: 'arl', label: 'ARL' }, { key: 'turnos', label: 'Turnos o jornadas' },
			{ key: 'mision', label: 'Misionalidad PESV' }, { key: 'vprop', label: 'Vehículos propios' }, { key: 'vvinc', label: 'Vehículos vinculados o de terceros' },
			{ key: 'vnoauto', label: 'Vehículos no automotores' }, { key: 'conductores', label: 'Conductores (directos y contratistas)' }, { key: 'clases', label: 'Clases de vehículo' }
		]},
		{ grupo: 'Aspectos HSEQ y certificaciones', campos: [
			{ key: 'respel', label: 'Residuos peligrosos generados (kg/mes)' }, { key: 'mtto', label: 'Mantenimiento propio de vehículos' },
			{ key: 'lavado', label: 'Lavado de vehículos propio' }, { key: 'combust', label: 'Almacenamiento de combustible' },
			{ key: 'certificador', label: 'Organismo certificador ISO' }, { key: 'isovence', label: 'Vigencia certificados ISO', type: 'date' },
			{ key: 'rucpct', label: 'Última calificación RUC (%)' }, { key: 'rucfecha', label: 'Fecha última auditoría RUC', type: 'date' },
			{ key: 'clientes', label: 'Principales clientes y exigencias contractuales', type: 'textarea' }, { key: 'exclusiones', label: 'Exclusiones declaradas en el alcance', type: 'textarea' },
			{ key: 'respsst', label: 'Responsable del SG-SST' }, { key: 'formsst', label: 'Formación del responsable' },
			{ key: 'licsst', label: 'Licencia SST vigente hasta', type: 'date' }, { key: 'liderpesv', label: 'Líder del PESV' }
		]}
	];
	const opcionesSelect: Record<string, string[]> = {
		radio: ['Nacional', 'Departamental', 'Municipal'], riesgo: ['I', 'II', 'III', 'IV', 'V'], mision: ['Prestación de servicios de transporte', 'Otra actividad que usa vehículos'],
		mtto: ['No, se contrata con talleres', 'Sí, en instalaciones propias'], lavado: ['No, se contrata', 'Sí, en instalaciones propias'], combust: ['No', 'Sí']
	};
	const estadoActividad = ['PROGRAMADA', 'EN_EJECUCION', 'EJECUTADA', 'REPROGRAMADA', 'CANCELADA'];
	const periodicidades = ['UNICA', 'DIARIA', 'SEMANAL', 'BIMENSUAL', 'BIMESTRAL', 'TRIMESTRAL', 'SEMESTRAL', 'ANUAL'];

	let tab = $state<TabId>('generalidades');
	let vigencia = $state(new Date().getFullYear());
	let sedeFiltro = $state('');
	let mes = $state(new Date().getMonth() + 1);
	let mesCronograma = $state(0);
	let cargando = $state(true);
	let guardando = $state(false);
	let error = $state('');
	let perfil = $state<Record<string, any>>({ ...perfilInicial });
	let sedes = $state<any[]>([]);
	let requisitos = $state<any[]>([]);
	let evidencias = $state<any[]>([]);
	let indicadores = $state<any[]>([]);
	let cronograma = $state<any[]>([]);
	let asignaciones = $state<any[]>([]);
	let divulgaciones = $state<any[]>([]);
	let responsables = $state<{ usuarios: any[]; conductores: any[] }>({ usuarios: [], conductores: [] });
	let sugerenciasAsignacion = $state<{ documentos: string[]; formatos: string[]; solicitantes: string[]; responsables: string[]; codigosFormato: string[] }>({ documentos: [], formatos: [], solicitantes: [], responsables: [], codigosFormato: [] });
	let normas = $state<any[]>([]);
	let analisis = $state<any[]>([]);
	let requisitosSinAnalisis = $state<any[]>([]);
	let auditoria = $state<any[]>([]);
	let qRequisito = $state('');
	let filtroElemento = $state('');
	let filtroNorma = $state('');
	let filtroRequisito = $state('');
	let mostrarFormReq = $state(false);
	let filtroEvidencia = $state('TODAS');
	let filtroAsignacion = $state('TODAS');
	let filtroActividad = $state('TODAS');
	let qHistorial = $state('');
	let qIndicador = $state('');
	let programaIndicador = $state('');
	let frecuenciaIndicador = $state('');
	let formSede = $state({ nombre: '', ciudad: '', departamento: '', direccion: '' });
	let formReq = $state({ codigo: '', elemento: '', numeral: '', nombre: '', descripcion: '', tipo_evidencia: '', frecuencia: '', normas: '', items: '' });
	let formEv = $state({ actividad: '', fecha_ejecucion: '', tipo_evidencia: '', responsable: '', codigo_formato: '', descripcion: '', ubicacion: '' });
	let requisitosEv = $state<string[]>([]);
	let itemsEv = $state<Record<string, string[]>>({});
	let sedesEv = $state<string[]>([]);
	let archivosEv = $state<File[]>([]);
	let archivoUbicacion = $state<Record<string, string>>({});
	let draftIndicadores = $state<Record<string, any>>({});
	let formAct = $state({ actividad: '', requisito_id: '', programa: '', fecha_programada: '', periodicidad: 'UNICA', repetir_hasta: '', responsable_usuario_id: '', responsable: '', observacion: '' });
	let sedesAct = $state<string[]>([]);
	let requisitosAsignacion = $state<string[]>([]);
 let itemsAsignacion = $state<Record<string, string[]>>({});
	let qRequisitoAsignacion = $state('');
	let formAsignacion = $state({ cronograma_id: '', actividad: '', documento: '', codigo_formato: '', vigencia: new Date().getFullYear(), frecuencia: 'MENSUAL', fecha_limite: '', medio_entrega: 'APLICACION_MOVIL', instrucciones: '', solicitante: '' });
	let formDivulgacion = $state({ titulo: '', resumen: '', contenido: '' });
	let divulgacionTodos = $state(true);
	let divulgacionIds = $state<string[]>([]);
	let divulgacionSearch = $state('');
	let divulgacionFiles = $state<File[]>([]);
	let divulgacionGuardando = $state(false);
	let inputDivulgacion: HTMLInputElement | undefined = $state();
	let recipients = $state<Array<{ tipo: 'ADMIN' | 'CONDUCTOR'; id: string; nombre: string; sede_ids: string[]; sede_nombre?: string }>>([]);
	let assignmentTarget = $state('ADMIN_AREA');
	let assignmentArea = $state('');
	let assignmentSite = $state('');
	let selectedAdminIds = $state<string[]>([]);
	let selectedDriverIds = $state<string[]>([]);
	let recipientSearch = $state('');
	let formNorma = $state({ codigo: '', nombre: '', entidad_emisora: '', tipo: '', fecha_expedicion: '', descripcion: '', texto: '' });
	let analysisDrafts = $state<Record<string, any>>({});
	let analysisPaste = $state('');
	let activityDrafts = $state<Record<string, any>>({});
	let followupDrafts = $state<Record<string, any>>({});
	let avisoDias = $state('7');

	const mesNombre = (m: number) => periodos[m - 1] ?? '';
	const nombreMedioEntrega = (value: string) => ({ APLICACION_MOVIL: 'Aplicación móvil', CORREO: 'Correo electrónico', WHATSAPP: 'WhatsApp', ONEDRIVE: 'Carpeta de OneDrive', FISICO: 'Físico en oficina HSEQ' } as Record<string, string>)[value] ?? value;
	const fechaHoy = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
	const fechaHumana = (value: string | Date | null) => value ? new Date(value).toLocaleDateString('es-CO', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }) : '—';
	const bytesHumano = (value: number) => value < 1024 * 1024 ? `${Math.ceil(value / 1024)} KB` : `${(value / (1024 * 1024)).toFixed(1)} MB`;
	const clabeArchivo = (file: File) => `${file.name}-${file.size}-${file.lastModified}`;
	const elementos = $derived([...new Set(requisitos.map((item) => item.elemento).filter(Boolean))].sort());
	const normasDisponibles = $derived([...new Set(requisitos.flatMap((item) => (item.normas ?? []).map((rel: any) => rel.norma_codigo)))].sort());
	const requisitosFiltrados = $derived(requisitos.filter((item) => {
		const q = qRequisito.toLocaleLowerCase('es');
		const texto = `${item.codigo} ${item.numeral ?? ''} ${item.nombre} ${item.descripcion ?? ''}`.toLocaleLowerCase('es');
		return (!q || texto.includes(q)) && (!filtroElemento || item.elemento === filtroElemento) && (!filtroNorma || item.normas?.some((rel: any) => rel.norma_codigo === filtroNorma)) && (!filtroRequisito || estadoRequisito(item.id) === filtroRequisito);
	}));
	const requisitosAsignacionFiltrados = $derived(requisitos.filter((item) => `${item.codigo} ${item.numeral ?? ''} ${item.nombre} ${item.descripcion ?? ''}`.toLocaleLowerCase('es').includes(qRequisitoAsignacion.toLocaleLowerCase('es'))));
	const requisitosAsignacionSeleccionados = $derived(requisitos.filter((item) => requisitosAsignacion.includes(item.id)));
	const evidenciasFiltradas = $derived(evidencias.filter((item) => (filtroEvidencia === 'TODAS' || item.estado === filtroEvidencia) && (!qHistorial || `${item.actividad} ${item.descripcion ?? ''}`.toLocaleLowerCase('es').includes(qHistorial.toLocaleLowerCase('es'))) && (!sedeFiltro || item.sedes?.some((s: any) => s.sede_id === sedeFiltro))));
	const evidenciasPorActividad = $derived.by(() => {
		const groups = new Map<string, { actividad: string; evidencias: any[] }>();
		for (const item of evidenciasFiltradas) {
			const actividad = String(item.actividad || 'Sin actividad').trim();
			const key = actividad.toLocaleLowerCase('es');
			if (!groups.has(key)) groups.set(key, { actividad, evidencias: [] });
			groups.get(key)!.evidencias.push(item);
		}
		return [...groups.values()].map((group) => ({ ...group, evidencias: group.evidencias.sort((a, b) => new Date(b.fecha_ejecucion || b.created_at).getTime() - new Date(a.fecha_ejecucion || a.created_at).getTime()) }));
	});
	const indicadoresFiltrados = $derived(indicadores.filter((item) => (!qIndicador || `${item.codigo} ${item.programa} ${item.nombre}`.toLocaleLowerCase('es').includes(qIndicador.toLocaleLowerCase('es'))) && (!programaIndicador || item.programa === programaIndicador) && (!frecuenciaIndicador || (item.frecuencia || item.periodicidad) === frecuenciaIndicador)));
	const asignacionesFiltradas = $derived(asignaciones.filter((item) => filtroAsignacion === 'TODAS' || item.destinatarios?.some((recipient: any) => recipient.seguimientos?.some((s: any) => s.estado === filtroAsignacion))));
	const periodosDeDestinatario = (recipient: any) => recipient.periodos ?? recipient.seguimientos ?? [];
	function avanceDestinatario(recipient: any) {
		const periods = periodosDeDestinatario(recipient);
		const proyectados = periods.filter((period: any) => period.estado !== 'NO_APLICA').length;
		const entregados = periods.filter((period: any) => ['RECIBIDA', 'POR_REVISAR', 'APROBADA', 'REQUIERE_AJUSTE'].includes(period.estado) && Boolean(period.evidencia_id) && (period.evidencia?.archivos?.length ?? 0) > 0).length;
		return {
			proyectados,
			entregados,
			pendientes: Math.max(0, proyectados - entregados),
			aprobados: periods.filter((period: any) => period.estado === 'APROBADA').length,
			porRevisar: periods.filter((period: any) => ['RECIBIDA', 'POR_REVISAR'].includes(period.estado)).length,
			ajustes: periods.filter((period: any) => period.estado === 'REQUIERE_AJUSTE').length,
			noAplica: periods.filter((period: any) => period.estado === 'NO_APLICA').length,
			porcentaje: proyectados ? Math.round(entregados * 100 / proyectados) : 0,
		};
	}
	function avanceAsignacion(item: any) {
		const recipients = (item.destinatarios ?? []).filter((recipient: any) => !recipient.retirado_at);
		return recipients.reduce((total: any, recipient: any) => {
			const progress = avanceDestinatario(recipient);
			total.proyectados += progress.proyectados;
			total.entregados += progress.entregados;
			total.pendientes += progress.pendientes;
			total.aprobados += progress.aprobados;
			total.porRevisar += progress.porRevisar;
			total.ajustes += progress.ajustes;
			total.noAplica += progress.noAplica;
			return total;
		}, { proyectados: 0, entregados: 0, pendientes: 0, aprobados: 0, porRevisar: 0, ajustes: 0, noAplica: 0 });
	}
	const actividadesFiltradas = $derived(cronograma.filter((item) => filtroActividad === 'TODAS' || item.estado === filtroActividad).filter((item) => !sedeFiltro || item.sedes?.some((s: any) => s.sede_id === sedeFiltro)));
	const cronogramaMatriz = $derived.by(() => {
		const groups = new Map<string, any>();
		for (const task of cronograma.filter((item) => !sedeFiltro || item.sedes?.some((site: any) => site.sede_id === sedeFiltro))) {
			if (task.estado === 'CANCELADA') continue;
			const key = task.serie_id || [task.programa, task.actividad, task.requisito_id, task.responsable_usuario_id, (task.sedes ?? []).map((site: any) => site.sede_id).join(',')].map((value) => String(value ?? '')).join('|');
			if (!groups.has(key)) groups.set(key, {
				key, actividad: task.actividad, programa: task.programa, requisito: task.requisito?.codigo,
				responsable: task.responsable, meses: Array.from({ length: 12 }, () => ({ programadas: 0, ejecutadas: 0 })),
				totalProgramadas: 0, totalEjecutadas: 0,
			});
			const row = groups.get(key);
			const prevista = String(task.fecha_reprogramada || task.fecha_programada || '').slice(0, 10);
			if (prevista.startsWith(`${vigencia}-`)) {
				const month = Number(prevista.slice(5, 7)) - 1;
				if (month >= 0 && month < 12) { row.meses[month].programadas += 1; row.totalProgramadas += 1; }
			}
			const ejecutada = String(task.fecha_ejecucion || (task.estado === 'EJECUTADA' ? prevista : '') || '').slice(0, 10);
			if (task.estado === 'EJECUTADA' && ejecutada.startsWith(`${vigencia}-`)) {
				const month = Number(ejecutada.slice(5, 7)) - 1;
				if (month >= 0 && month < 12) { row.meses[month].ejecutadas += 1; row.totalEjecutadas += 1; }
			}
		}
		return [...groups.values()].sort((a, b) => `${a.programa ?? ''} ${a.actividad}`.localeCompare(`${b.programa ?? ''} ${b.actividad}`, 'es'));
	});
	const requisitosCumplen = $derived(requisitos.filter((item) => estadoRequisito(item.id) === 'CUMPLE').length);
	const evidenciasVigencia = $derived(evidencias.length);
	const cobertura = $derived(requisitos.length ? Math.round((requisitos.filter((item) => ['CUMPLE', 'PARCIAL'].includes(estadoRequisito(item.id))).length / requisitos.length) * 100) : 0);
	const requisitosSinEvidencia = $derived(requisitos.filter((item) => estadoRequisito(item.id) === 'SIN_EVIDENCIA'));
	const ultimasEvidencias = $derived([...evidencias].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 8));
	const indicadoresPendientes = $derived(indicadores.filter((item) => !item.valores?.some((valor: any) => valor.mes === mes)).length);
	const actividadesPorVencer = $derived(cronograma.filter((item) => !['EJECUTADA', 'CANCELADA'].includes(item.estado) && new Date(item.fecha_programada) < new Date(`${fechaHoy()}T00:00:00`)).length);

	function estadoRequisito(id: string) {
		const links = evidencias.flatMap((e) => e.requisitos ?? []).filter((link: any) => link.requisito_id === id);
		if (!links.length) return 'SIN_EVIDENCIA';
		if (links.some((link: any) => link.veredicto === 'REQUIERE_AJUSTE')) return 'REQUIERE_AJUSTE';
		if (links.some((link: any) => link.veredicto === 'POR_REVISAR')) return 'POR_REVISAR';
		if (links.every((link: any) => ['CUMPLE', 'NO_APLICA'].includes(link.veredicto))) return links.every((link: any) => link.veredicto === 'NO_APLICA') ? 'NO_APLICA' : 'CUMPLE';
		return 'PARCIAL';
	}
	function nombreEstado(value: string) { return resultados.find((item) => item.value === value)?.label ?? value.replaceAll('_', ' '); }
	function initDrafts(data = indicadores) {
		const next: Record<string, any> = {};
		for (const item of data) {
			const valor = item.valores?.find((entry: any) => entry.mes === mes);
			next[item.codigo] = { numerador: valor?.numerador == null ? '' : String(valor.numerador), denominador: valor?.denominador == null ? '' : String(valor.denominador), estado: valor?.estado ?? 'PENDIENTE', observacion: valor?.observacion ?? '', evidencia_ids: (valor?.evidencias ?? []).map((e: any) => e.evidencia_id) };
		}
		draftIndicadores = next;
	}
	function initAnalysis(data: any) {
		const next: Record<string, any> = {};
		for (const item of data.analisis ?? []) next[item.requisito_id ?? 'general'] = { aplicabilidad: item.aplicabilidad, justificacion: item.justificacion ?? '', observacion: item.observacion ?? '', normas: item.normas?.map((n: any) => n.norma_codigo) ?? [] };
		for (const item of data.requisitos_sin_analisis ?? []) next[item.id] = { aplicabilidad: 'PENDIENTE', justificacion: '', observacion: '', normas: [] };
		analysisDrafts = next;
	}
	function initFollowups(items = asignaciones) {
		const next: Record<string, any> = {};
		for (const assignment of items) for (const recipient of assignment.destinatarios ?? []) for (const followup of recipient.seguimientos ?? []) next[followup.id] = { estado: followup.estado, observacion: followup.observacion ?? '' };
		followupDrafts = next;
	}
	function initActivityDrafts(items = cronograma) {
		const next: Record<string, any> = {};
		for (const item of items) next[item.id] = { estado: item.estado, nueva_fecha: item.nueva_fecha ? String(item.nueva_fecha).slice(0, 10) : '', fecha_ejecucion: item.fecha_ejecucion ? String(item.fecha_ejecucion).slice(0, 10) : fechaHoy(), observacion: item.observacion ?? '' };
		activityDrafts = next;
	}

	async function cargar() {
		cargando = true;
		error = '';
		try {
			const [profile, sites, reqs, evidence, metrics, agenda, assign, people, standards, analysis, log, suggestions, disclosureRows] = await Promise.all([
				hseqApi.generalidades(), hseqApi.sedes(), hseqApi.requisitos({ incluirInactivos: false }), hseqApi.evidencias(vigencia),
				hseqApi.indicadores(vigencia), hseqApi.cronograma(vigencia), hseqApi.asignaciones(vigencia), hseqApi.responsables(),
				hseqApi.normas(), hseqApi.analisisNormativo(vigencia), hseqApi.auditoria(vigencia), hseqApi.sugerenciasAsignacion(), hseqApi.divulgaciones(vigencia)
			]);
			perfil = { ...perfilInicial, ...(profile?.datos ?? {}) };
			sedes = sites; requisitos = reqs; evidencias = evidence; indicadores = metrics; cronograma = agenda; asignaciones = assign; divulgaciones = disclosureRows;
			responsables = people; normas = standards; analisis = analysis.analisis; requisitosSinAnalisis = analysis.requisitos_sin_analisis; auditoria = log; sugerenciasAsignacion = suggestions;
			initDrafts(metrics); initAnalysis(analysis); initFollowups(assign); initActivityDrafts(agenda);
		} catch (cause) { error = cause instanceof Error ? cause.message : 'No se pudo cargar el Centro de evidencias.'; }
		finally { cargando = false; }
	}

	onMount(() => {
		const requested = page.url.searchParams.get('tab') as TabId | null;
		if (requested && tabs.some((item) => item.id === requested)) tab = requested;
		void cargar();
	});
	$effect(() => {
		const requested = page.url.searchParams.get('tab') as TabId | null;
		if (requested && tabs.some((item) => item.id === requested) && requested !== tab) tab = requested;
	});
	async function abrirTab(next: TabId) {
		tab = next;
		const url = new URL(page.url);
		url.searchParams.set('tab', next);
		await goto(url, { replaceState: true, keepFocus: true, noScroll: true });
	}
	async function cambiarVigencia() {
		formAsignacion.vigencia = vigencia;
		await cargar();
	}
	function cambiarMes() { initDrafts(); }
	function escogerSede(event: Event, target: 'evidencia' | 'actividad' | 'destinatario', index = 0) {
		const values = Array.from((event.currentTarget as HTMLSelectElement).selectedOptions, (option) => option.value);
		if (target === 'evidencia') sedesEv = values;
		else if (target === 'actividad') sedesAct = values;
		else recipients[index].sede_ids = values;
	}
	function alternarReq(reqId: string) {
		if (requisitosEv.includes(reqId)) {
			requisitosEv = requisitosEv.filter((id) => id !== reqId);
			const next = { ...itemsEv };
			delete next[reqId];
			itemsEv = next;
		} else {
			const requisito = requisitos.find((item) => item.id === reqId);
			requisitosEv = [...requisitosEv, reqId];
			itemsEv = { ...itemsEv, [reqId]: (requisito?.items ?? []).map((item: any) => item.id) };
		}
	}
	function alternarItem(reqId: string, itemId: string) {
		const selected = new Set(itemsEv[reqId] ?? []);
		selected.has(itemId) ? selected.delete(itemId) : selected.add(itemId);
		itemsEv = { ...itemsEv, [reqId]: [...selected] };
	}
	function seleccionarArchivos(event: Event) { archivosEv = Array.from((event.currentTarget as HTMLInputElement).files ?? []); }
	function keyArchivo(file: File) { return clabeArchivo(file); }
	function requisitosDeProceso(elemento: string) { return requisitos.filter((item) => item.elemento === elemento); }
	function resumenNorma(code: string) { return normas.find((item) => item.codigo === code)?.nombre ?? code; }
	function prepararAsignacionRequisito(requisito: any, item?: any) {
  if (!puedeEditar) return;
  requisitosAsignacion = [requisito.id];
  itemsAsignacion = { [requisito.id]: item ? [item.id] : [] };
  qRequisitoAsignacion = '';
  formAsignacion = { ...formAsignacion, actividad: item?.nombre ?? requisito.nombre, documento: item?.nombre ?? requisito.tipo_evidencia ?? requisito.nombre, vigencia };
  void abrirTab('asignaciones');
 }
 function prepararCargaRequisito(requisito: any, item?: any) {
  if (!puedeCargar) return;
		requisitosEv = [requisito.id];
		itemsEv = { [requisito.id]: item ? [item.id] : (requisito.items ?? []).map((row: any) => row.id) };
		void abrirTab('cargar');
	}

	async function guardarPerfil() {
  if (!puedeEditar) { toast.error('Tu acceso es de consulta.'); return; }
		guardando = true;
		try { await hseqApi.guardarGeneralidades(perfil); await cargar(); toast.success('Generalidades guardadas.'); }
		catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudo guardar la ficha.'); }
		finally { guardando = false; }
	}
	async function guardarSede() {
  if (!puedeEditar) { toast.error('Tu acceso es de consulta.'); return; }
		if (!formSede.nombre.trim()) return;
		try { await hseqApi.crearSede(formSede); formSede = { nombre: '', ciudad: '', departamento: '', direccion: '' }; sedes = await hseqApi.sedes(); toast.success('Sede agregada.'); }
		catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudo crear la sede.'); }
	}
	async function guardarRequisito() {
  if (!puedeEditar) { toast.error('Tu acceso es de consulta.'); return; }
		if (!formReq.nombre.trim()) return;
		guardando = true;
		try {
			await hseqApi.crearRequisito({ ...formReq, normas: parseNormas(formReq.normas), items: formReq.items.split('\n').map((nombre) => nombre.trim()).filter(Boolean).map((nombre) => ({ nombre, tipo_evidencia: formReq.tipo_evidencia })) });
			formReq = { codigo: '', elemento: '', numeral: '', nombre: '', descripcion: '', tipo_evidencia: '', frecuencia: '', normas: '', items: '' }; mostrarFormReq = false;
			requisitos = await hseqApi.requisitos(); toast.success('Requisito añadido al catálogo de esta empresa.');
		} catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudo agregar el requisito.'); }
		finally { guardando = false; }
	}
	function parseNormas(text: string) { return Object.fromEntries(text.split(',').map((part) => part.trim().split(':')).filter(([key, value]) => key && value).map(([key, value]) => [key.trim(), value.trim()])); }
	async function cargarEvidencia() {
  if (!puedeCargar) { toast.error('Tu acceso permite consultar, pero no cargar evidencias.'); return; }
		if (!formEv.actividad.trim()) return;
		const grande = archivosEv.find((file) => file.size > 50 * 1024 * 1024);
		if (grande) { toast.error(`${grande.name}: el límite es 50 MB.`); return; }
		guardando = true;
		try {
			const evidence = await hseqApi.crearEvidencia({ ...formEv, vigencia, sede_ids: sedesEv, vinculos: requisitosEv.map((requisito_id) => ({ requisito_id, item_ids: itemsEv[requisito_id] ?? [] })) });
			const failed: string[] = [];
			for (const file of archivosEv) { try { await hseqApi.subirArchivo(evidence.id, file, archivoUbicacion[keyArchivo(file)] || formEv.ubicacion); } catch { failed.push(file.name); } }
			formEv = { actividad: '', fecha_ejecucion: '', tipo_evidencia: '', responsable: '', codigo_formato: '', descripcion: '', ubicacion: '' };
			requisitosEv = []; itemsEv = {}; sedesEv = []; archivosEv = []; archivoUbicacion = {};
			evidencias = await hseqApi.evidencias(vigencia); requisitos = await hseqApi.requisitos();
			if (failed.length) toast.error(`La ficha quedó guardada. No se cargaron: ${failed.join(', ')}.`); else toast.success('Evidencia guardada y verificada.');
		} catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudo guardar la evidencia.'); }
		finally { guardando = false; }
	}
	async function anexarArchivos(id: string, event: Event) {
		if (!puedeEditar) return;
		const input = event.currentTarget as HTMLInputElement;
		const files = Array.from(input.files ?? []);
		if (!files.length) return;
		if (files.some((file) => file.size > 50 * 1024 * 1024)) { toast.error('Cada archivo puede pesar hasta 50 MB.'); input.value = ''; return; }
		guardando = true;
		try {
			const failed: string[] = [];
			for (const file of files) { try { await hseqApi.subirArchivo(id, file); } catch { failed.push(file.name); } }
			await cargar();
			const nextVistas = { ...archivosConVista }; delete nextVistas[id]; archivosConVista = nextVistas;
			if (failed.length) toast.error(`No se cargaron: ${failed.join(', ')}.`); else toast.success('Archivos anexados.');
		} finally { input.value = ''; guardando = false; }
	}
	async function guardarVeredicto(evidence: any, link: any) {
  if (!puedeEditar) { toast.error('Tu acceso es de consulta.'); return; }
		if (link.veredicto === 'REQUIERE_AJUSTE' && !String(link.observacion ?? '').trim()) { toast.error('Escribe el motivo del rechazo antes de guardar.'); return; }
		try { await hseqApi.revisarVinculo(evidence.id, link.id, link.veredicto, link.observacion ?? ''); evidencias = await hseqApi.evidencias(vigencia); toast.success('Veredicto guardado para el ítem.'); }
		catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudo guardar la revisión.'); }
	}
	async function guardarIndicador(item: any) {
  if (!puedeEditar) { toast.error('Tu acceso es de consulta.'); return; }
		const draft = draftIndicadores[item.codigo]; if (!draft) return;
		try { await hseqApi.guardarValor(item.codigo, vigencia, mes, draft); indicadores = await hseqApi.indicadores(vigencia); initDrafts(); toast.success(`Indicador actualizado · ${mesNombre(mes)}.`); }
		catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudo guardar el indicador.'); }
	}
	function toggleIndicadorEvidencia(codigo: string, evidenciaId: string) {
		const draft = draftIndicadores[codigo];
		if (!draft) return;
		const evidencia_ids = draft.evidencia_ids.includes(evidenciaId) ? draft.evidencia_ids.filter((id: string) => id !== evidenciaId) : [...draft.evidencia_ids, evidenciaId];
		draftIndicadores = { ...draftIndicadores, [codigo]: { ...draft, evidencia_ids } };
	}
	function areasDeUsuario(person: any): string[] {
		const values = Array.isArray(person.area) ? person.area : [person.area];
		return values.map((value: unknown) => String(value ?? '').trim()).filter(Boolean);
	}
	function normalizarSedePESV(value: unknown): string {
		return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
	}
	function toggleAdminSelection(id: string) {
		selectedAdminIds = selectedAdminIds.includes(id) ? selectedAdminIds.filter((value) => value !== id) : [...selectedAdminIds, id];
	}
	function toggleDriverSelection(id: string) {
		selectedDriverIds = selectedDriverIds.includes(id) ? selectedDriverIds.filter((value) => value !== id) : [...selectedDriverIds, id];
	}
	function addSelectedRecipients() {
		let targets: Array<{ person: any; tipo: 'ADMIN' | 'CONDUCTOR' }> = [];
		if (assignmentTarget === 'ADMIN_AREA') {
			if (!assignmentArea) { toast.error('Selecciona un área administrativa.'); return; }
			targets = responsables.usuarios.filter((person) => areasDeUsuario(person).includes(assignmentArea)).map((person) => ({ person, tipo: 'ADMIN' }));
		} else if (assignmentTarget === 'ADMIN_SPECIFIC') {
			targets = responsables.usuarios.filter((person) => selectedAdminIds.includes(person.id)).map((person) => ({ person, tipo: 'ADMIN' }));
		} else if (assignmentTarget === 'ALL') {
			targets = [
				...responsables.usuarios.map((person) => ({ person, tipo: 'ADMIN' as const })),
				...responsables.conductores.map((person) => ({ person, tipo: 'CONDUCTOR' as const }))
			];
		} else if (assignmentTarget === 'ALL_DRIVERS') {
			targets = responsables.conductores.map((person) => ({ person, tipo: 'CONDUCTOR' }));
		} else if (assignmentTarget === 'DRIVER_SPECIFIC') {
			targets = responsables.conductores.filter((person) => selectedDriverIds.includes(person.id)).map((person) => ({ person, tipo: 'CONDUCTOR' }));
		} else if (assignmentTarget === 'DRIVER_SITE') {
			if (!assignmentSite) { toast.error('Selecciona Yopal o Villanueva.'); return; }
			targets = responsables.conductores.filter((person) => normalizarSedePESV(person.sede_trabajo) === normalizarSedePESV(assignmentSite)).map((person) => ({ person, tipo: 'CONDUCTOR' }));
		}
		if (!targets.length) { toast.error('No hay personas activas que coincidan con esta selección.'); return; }
		const existing = new Set(recipients.map((person) => person.tipo + ':' + person.id));
		const additions = targets.filter(({ person, tipo }) => !existing.has(tipo + ':' + person.id)).map(({ person, tipo }) => {
			const nombreSede = tipo === 'CONDUCTOR' ? String(person.sede_trabajo ?? '') : '';
			const site = sedes.find((item) => normalizarSedePESV(item.nombre) === normalizarSedePESV(nombreSede));
			return { tipo, id: person.id, nombre: tipo === 'ADMIN' ? person.nombre : (person.nombre + ' ' + (person.apellido ?? '')).trim(), sede_ids: site ? [site.id] : [], sede_nombre: site?.nombre ?? nombreSede };
		});
		if (!additions.length) { toast.info('Las personas seleccionadas ya están en la asignación.'); return; }
		recipients = [...recipients, ...additions];
		selectedAdminIds = []; selectedDriverIds = []; recipientSearch = '';
		toast.success(additions.length + ' destinatario(s) agregado(s).');
	}
	function removeRecipient(index: number) { recipients = recipients.filter((_, i) => i !== index); }
	function toggleRequisitoAsignacion(id: string) { requisitosAsignacion = requisitosAsignacion.includes(id) ? requisitosAsignacion.filter((value) => value !== id) : [...requisitosAsignacion, id]; if (!requisitosAsignacion.includes(id)) { const next = { ...itemsAsignacion }; delete next[id]; itemsAsignacion = next; } }
 function toggleItemAsignacion(reqId: string, itemId: string) { const selected = new Set(itemsAsignacion[reqId] ?? []); selected.has(itemId) ? selected.delete(itemId) : selected.add(itemId); itemsAsignacion = { ...itemsAsignacion, [reqId]: [...selected] }; }

 async function retirarAsignacion(item: any) {
  if (!puedeEditar || !window.confirm('¿Retirar esta asignación? Se conservarán las entregas y el historial.')) return;
  try { await hseqApi.retirarAsignacion(item.id); await cargar(); toast.success('Asignación retirada. Historial conservado.'); }
  catch (e) { toast.error(e instanceof Error ? e.message : 'No se pudo retirar.'); }
 }
 function editarAsignacion(item: any) {
  editandoAsignacion = item.id;
  formAsignacion = { cronograma_id:item.cronograma_id || '', actividad:item.actividad, documento:item.documento, codigo_formato:item.codigo_formato || '', vigencia:item.vigencia, frecuencia:item.frecuencia, fecha_limite:item.fecha_limite?.slice(0,10) || '', medio_entrega:item.medio_entrega, instrucciones:item.instrucciones || '', solicitante:item.solicitante || '' };
  requisitosAsignacion = (item.requisitos?.map((r: any) => r.requisito_id) || [item.requisito_id]).filter(Boolean);
  itemsAsignacion = Object.fromEntries((item.requisitos ?? []).map((r: any) => [r.requisito_id, (r.items ?? []).map((e: any) => e.requisito_item_id)]));
  recipients = item.destinatarios.filter((r: any) => !r.retirado_at).map((r: any) => ({ tipo:r.destinatario_tipo, id:r.destinatario_id, nombre:r.destinatario_nombre || 'Responsable', sede_id:r.sede_id }));
  document.querySelector('.assignment-create-grid')?.scrollIntoView({ behavior:'smooth' });
 }
	async function guardarAsignacion() {
  if (!puedeEditar) { toast.error('Tu acceso es de consulta.'); return; }
		const assigned = recipients.filter((item) => item.id);
		if (!formAsignacion.actividad.trim() || !formAsignacion.documento.trim() || !requisitosAsignacion.length || !assigned.length) { toast.error('Completa la actividad, el documento, selecciona al menos un requisito y agrega destinatarios.'); return; }
		guardando = true;
		try {
			const payload = { ...formAsignacion, vigencia: formAsignacion.vigencia, requisito_ids: requisitosAsignacion, requisito_items: Object.fromEntries(requisitosAsignacion.map((reqId) => [reqId, itemsAsignacion[reqId] ?? []])), destinatarios: assigned }; if (editandoAsignacion) await hseqApi.actualizarAsignacion(editandoAsignacion, payload); else await hseqApi.crearAsignacion(payload); editandoAsignacion = '';
			asignaciones = await hseqApi.asignaciones(vigencia); initFollowups();
			formAsignacion = { cronograma_id: '', actividad: '', documento: '', codigo_formato: '', vigencia, frecuencia: 'MENSUAL', fecha_limite: '', medio_entrega: 'APLICACION_MOVIL', instrucciones: '', solicitante: '' };
			requisitosAsignacion = []; qRequisitoAsignacion = '';
			recipients = []; toast.success('Asignación guardada. Usa los enlaces de envío manual para correo o WhatsApp.');
		} catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudo crear la asignación.'); }
		finally { guardando = false; }
	}
	function toggleDestinatarioDivulgacion(id: string) {
		divulgacionIds = divulgacionIds.includes(id) ? divulgacionIds.filter((item) => item !== id) : [...divulgacionIds, id];
	}
	async function crearDivulgacion() {
		if (!puedeEditar || divulgacionGuardando) return;
		if (!formDivulgacion.titulo.trim()) { toast.error('Escribe un título para la divulgación.'); return; }
		if (!formDivulgacion.contenido.trim() && !divulgacionFiles.length) { toast.error('Agrega contenido o por lo menos un archivo.'); return; }
		if (!divulgacionTodos && !divulgacionIds.length) { toast.error('Selecciona los conductores que recibirán la divulgación.'); return; }
		divulgacionGuardando = true;
		let draft: any = null;
		try {
			draft = await hseqApi.crearDivulgacion({ ...formDivulgacion, vigencia, todos_conductores: divulgacionTodos, destinatario_ids: divulgacionTodos ? [] : divulgacionIds });
			const files = divulgacionFiles;
			formDivulgacion = { titulo: '', resumen: '', contenido: '' }; divulgacionFiles = []; divulgacionIds = []; divulgacionTodos = true;
			if (inputDivulgacion) inputDivulgacion.value = '';
			for (const file of files) await hseqApi.subirArchivoDivulgacion(draft.id, file);
			await cargar();
			toast.success('Divulgación guardada como borrador. Revísala y publícala para notificar a sus destinatarios.');
		} catch (cause) {
			if (draft?.id) await cargar();
			toast.error(cause instanceof Error ? (draft?.id ? `Borrador creado, pero no se completó la carga: ${cause.message}` : cause.message) : 'No se pudo guardar la divulgación.');
		} finally { divulgacionGuardando = false; }
	}
	async function publicarDivulgacion(item: any) {
		if (!puedeEditar) return;
		try { await hseqApi.publicarDivulgacion(item.id); await cargar(); toast.success('Divulgación publicada. Se notificó a los conductores asignados.'); }
		catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudo publicar la divulgación.'); }
	}
	async function cerrarDivulgacion(item: any) {
		if (!puedeEditar) return;
		try { await hseqApi.cerrarDivulgacion(item.id); await cargar(); toast.success('Divulgación cerrada.'); }
		catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudo cerrar la divulgación.'); }
	}
	async function guardarSeguimiento(assignment: any, recipient: any, item: any) {
  if (!puedeEditar) { toast.error('Tu acceso es de consulta.'); return; }
		if (followupDrafts[item.id].estado === 'REQUIERE_AJUSTE') { const motivo = window.prompt('Motivo de la solicitud de ajuste')?.trim(); if (!motivo) return; followupDrafts[item.id].observacion = motivo; }
		try { await hseqApi.actualizarSeguimiento(assignment.id, item.id, followupDrafts[item.id]); asignaciones = await hseqApi.asignaciones(vigencia); initFollowups(); toast.success('Seguimiento actualizado.'); }
		catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudo actualizar el seguimiento.'); }
	}
	async function crearActividad() {
  if (!puedeEditar) { toast.error('Tu acceso es de consulta.'); return; }
		if (!formAct.actividad.trim() || !formAct.fecha_programada) return;
		guardando = true;
		try {
			const users = formAct.responsable_usuario_id ? [{ destinatario_tipo: 'ADMIN', destinatario_id: formAct.responsable_usuario_id, rol: 'RESPONSABLE' }] : [];
			await hseqApi.crearActividad({ ...formAct, sede_ids: sedesAct, asignaciones: users });
			cronograma = await hseqApi.cronograma(vigencia); initActivityDrafts();
			formAct = { actividad: '', requisito_id: '', programa: '', fecha_programada: '', periodicidad: 'UNICA', repetir_hasta: '', responsable_usuario_id: '', responsable: '', observacion: '' };
			sedesAct = []; toast.success('Actividad programada.');
		} catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudo programar la actividad.'); }
		finally { guardando = false; }
	}
	async function actualizarActividad(item: any) {
  if (!puedeEditar) { toast.error('Tu acceso es de consulta.'); return; }
		try { await hseqApi.actualizarActividad(item.id, activityDrafts[item.id]); cronograma = await hseqApi.cronograma(vigencia); initActivityDrafts(); toast.success('Gestión de actividad guardada.'); }
		catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudo actualizar la actividad.'); }
	}
	async function guardarAnalisis(reqId: string) {
  if (!puedeEditar) { toast.error('Tu acceso es de consulta.'); return; }
		try { await hseqApi.guardarAnalisis(reqId, { ...analysisDrafts[reqId], vigencia }); const response = await hseqApi.analisisNormativo(vigencia); analisis = response.analisis; requisitosSinAnalisis = response.requisitos_sin_analisis; initAnalysis(response); toast.success('Análisis de aplicabilidad guardado.'); }
		catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudo guardar el análisis.'); }
	}
	async function crearNorma() {
  if (!puedeEditar) { toast.error('Tu acceso es de consulta.'); return; }
		if (!formNorma.nombre.trim()) return;
		try { await hseqApi.crearNorma(formNorma); normas = await hseqApi.normas(); formNorma = { codigo: '', nombre: '', entidad_emisora: '', tipo: '', fecha_expedicion: '', descripcion: '', texto: '' }; toast.success('Norma agregada al catálogo.'); }
		catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudo guardar la norma.'); }
	}
	function downloadCsv(filename: string, rows: unknown[][]) {
		const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? '').replaceAll('"', '""')}"`).join(',')).join('\r\n');
		const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' })); link.download = filename; link.click(); URL.revokeObjectURL(link.href);
	}
	function exportarHistorial() { downloadCsv(`centro-evidencias-${vigencia}.csv`, [['Fecha', 'Actividad', 'Responsable', 'Estado', 'Requisitos', 'Archivos'], ...evidenciasFiltradas.map((item) => [fechaHumana(item.fecha_ejecucion ?? item.created_at), item.actividad, item.responsable, item.estado, item.requisitos?.map((link: any) => link.requisito?.codigo).join(' | '), item.archivos?.map((file: any) => file.nombre_archivo).join(' | ')])]); }
	function exportarMatriz() { downloadCsv(`matriz-requisitos-${vigencia}.csv`, [['Elemento', 'Código', 'Numeral', 'Requisito', 'Estado', 'Evidencias'], ...requisitos.map((item) => [item.elemento, item.codigo, item.numeral, item.nombre, nombreEstado(estadoRequisito(item.id)), evidencias.flatMap((ev) => ev.requisitos ?? []).filter((link: any) => link.requisito_id === item.id).length])]); }
	function exportarIndicadores() { downloadCsv(`indicadores-${vigencia}.csv`, [['Código', 'Programa', 'Indicador', ...periodos], ...indicadores.map((item) => [item.codigo, item.programa, item.nombre, ...periodos.map((_, i) => { const value = item.valores?.find((record: any) => record.mes === i + 1); return value?.estado === 'NO_APLICA' ? 'No aplica' : value ? `${value.numerador ?? ''}/${value.denominador ?? ''}` : '' })])]); }
	function exportarCronograma() { downloadCsv(`cronograma-${vigencia}.csv`, [['Fecha', 'Actividad', 'Programa', 'Requisito', 'Responsable', 'Sede', 'Periodicidad', 'Estado'], ...cronograma.map((item) => [fechaHumana(item.fecha_programada), item.actividad, item.programa, item.requisito?.codigo, item.responsable, item.sedes?.map((s: any) => s.sede?.nombre).join(' / ') || item.sede, item.periodicidad, item.estado])]); }
	function exportarRespaldo() { const payload = { version: 1, fecha: new Date().toISOString(), vigencia, perfil, sedes, requisitos, evidencias, indicadores, cronograma, asignaciones, normas, analisis }; const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })); link.download = `respaldo-centro-evidencias-${vigencia}.json`; link.click(); URL.revokeObjectURL(link.href); }
	function mensaje(item: any, recipient: any) {
		const reqs = (item.requisitos ?? []).map((link: any) => link.requisito?.codigo).filter(Boolean).join(', ') || item.requisito?.codigo;
		const frecuencia = frecuenciasAsignacion.find((option) => option.value === item.frecuencia)?.label ?? item.frecuencia;
		return `Hola ${recipient.destinatario_nombre || ''}, comparto la asignación “${item.actividad}”: ${item.documento}.${reqs ? ` Requisitos: ${reqs}.` : ''}${item.codigo_formato ? ` Formato: ${item.codigo_formato}.` : ''} Frecuencia: ${frecuencia} · ${item.vigencia}.${item.fecha_limite ? ` Entrega antes de ${fechaHumana(item.fecha_limite)}.` : ''} Medio de entrega: ${nombreMedioEntrega(item.medio_entrega || 'APLICACION_MOVIL')}.${item.instrucciones ? ` Instrucciones: ${item.instrucciones}` : ''}`;
	}
	function correoManual(item: any, recipient: any) { return `mailto:?subject=${encodeURIComponent(`Evidencia solicitada: ${item.documento}`)}&body=${encodeURIComponent(mensaje(item, recipient))}`; }
	function whatsappManual(item: any, recipient: any) { const person = responsables.usuarios.find((u) => u.id === recipient.destinatario_id) ?? responsables.conductores.find((u) => u.id === recipient.destinatario_id); const phone = String(person?.telefono ?? '').replace(/\D/g, ''); return `https://wa.me/${phone}?text=${encodeURIComponent(mensaje(item, recipient))}`; }
	function promptAnalisis() { return `Analiza la aplicabilidad normativa para la empresa con base únicamente en el catálogo de requisitos y los datos de generalidades guardados en el sistema. Devuelve JSON con filas {"requisito_id":"...","aplicabilidad":"APLICA|NO_APLICA|EN_REVISION|PENDIENTE","normas":["codigo"],"justificacion":"..."}. Vigencia: ${vigencia}. No inventes normas ni datos.`; }
	async function copiarPrompt() { try { await navigator.clipboard.writeText(promptAnalisis()); toast.success('Instrucción copiada.'); } catch { analysisPaste = promptAnalisis(); } }
	async function importarAnalisis() {
  if (!puedeEditar) { toast.error('Tu acceso es de consulta.'); return; }
		try { const parsed = JSON.parse(analysisPaste); const rows = Array.isArray(parsed) ? parsed : parsed.resultados; if (!Array.isArray(rows)) throw new Error('El JSON debe ser una lista de resultados.'); for (const row of rows) await hseqApi.guardarAnalisis(String(row.requisito_id ?? 'general'), { ...row, vigencia }); const data = await hseqApi.analisisNormativo(vigencia); analisis = data.analisis; requisitosSinAnalisis = data.requisitos_sin_analisis; initAnalysis(data); toast.success(`${rows.length} filas importadas.`); } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'El resultado no es JSON válido.'); }
	}

 onMount(() => {
  let lastNotice = '';
  let fetching = false;
  async function refrescarEntregas() {
   if (fetching || cargando || guardando || editandoAsignacion || document.visibilityState !== 'visible' || document.activeElement?.matches('input,select,textarea')) return;
   fetching = true;
   try { const [rows, files, disclosures] = await Promise.all([hseqApi.asignaciones(vigencia), hseqApi.evidencias(vigencia), hseqApi.divulgaciones(vigencia)]); asignaciones = rows; evidencias = files; divulgaciones = disclosures; initFollowups(); }
   catch { /* La siguiente reconexión vuelve a consultar; conserva los datos visibles. */ }
   finally { fetching = false; }
  }
  const unsubscribe = notificacionesStore.subscribe((state) => {
   const notice = state.items.find((n) => ['HSEQ_REVISION','HSEQ_MI_ACTIVIDAD','HSEQ_ASIGNACION'].includes(n.referencia_tipo ?? ''));
   if (notice && notice.id !== lastNotice) { lastNotice = notice.id; void refrescarEntregas(); }
  });
  const timer = window.setInterval(() => void refrescarEntregas(), 30000);
  const resume = () => { void refrescarEntregas(); };
  window.addEventListener('online', resume); document.addEventListener('visibilitychange', resume);
  return () => { unsubscribe(); window.clearInterval(timer); window.removeEventListener('online', resume); document.removeEventListener('visibilitychange', resume); };
 });
</script>

<svelte:head><title>Centro de evidencias HSEQ/PESV</title><meta name="description" content="Requisitos, evidencias, indicadores y seguimiento del sistema integrado." /></svelte:head>

<div class="evidence-center">
	<div class="pesv-access-toolbar"><span class="access-chip" class:read-only={!puedeEditar}>{puedeEditar ? 'Acceso completo' : puedeCargar ? 'Consulta y cargue de evidencias' : 'Solo consulta'}</span></div>
	<div class="workspace-head">
	<header class="page-card topbar">
		<div class="heading"><div class="eyebrow">SISTEMA INTEGRADO · HSEQ / PESV</div><h1>Centro de evidencias</h1><p>Requisitos, soportes, indicadores y seguimiento del sistema integrado.</p></div>
		<div class="global-controls"><label>Vigencia<input type="number" min="2000" max="2200" bind:value={vigencia} onchange={cambiarVigencia} /></label><label>Sede<select bind:value={sedeFiltro}><option value="">Todas</option>{#each sedes as sede (sede.id)}<option value={sede.id}>{sede.nombre}</option>{/each}</select></label><button class="icon-button" title="Actualizar" onclick={cargar}>↻</button></div>
	</header>
	<nav class="tabs" aria-label="Vistas del Centro de evidencias">
		{#each tabs as item (item.id)}<button class:active={tab === item.id} onclick={() => abrirTab(item.id)}><item.icon size={16} strokeWidth={1.8} />{item.label}</button>{/each}
	</nav>
	</div>
	{#if cargando}<div class="loading"><span class="spinner"></span>Cargando información del centro…</div>
	{:else if error}<section class="panel error-panel"><strong>No se pudo cargar el centro.</strong><p>{error}</p><button class="button primary" onclick={cargar}>Reintentar</button></section>
	{:else}
		{#if tab === 'generalidades'}
			<section class="view-heading"><div><div class="eyebrow">CONTEXTO ORGANIZACIONAL</div><h2>Generalidades de la empresa</h2><p>La ficha define el alcance del sistema y ayuda a determinar los requisitos aplicables.</p></div><span class="badge"><Building2 size={14} /> {perfil.razon || 'Empresa'}</span></section>
			<div class="profile-layout"><div class="profile-sections">{#each camposPerfil as grupo (grupo.grupo)}
				<section class="panel"><div class="panel-heading"><div><h3>{grupo.grupo}</h3><p>Información de referencia del sistema integrado.</p></div></div><div class="form-grid">
					{#each grupo.campos as campo (campo.key)}<label class:wide={campo.type === 'textarea'}>{campo.label}
						{#if campo.type === 'textarea'}<textarea disabled={!puedeEditar} rows="3" bind:value={perfil[campo.key]}></textarea>
						{:else if campo.type === 'date'}<input disabled={!puedeEditar} type="date" bind:value={perfil[campo.key]} />
						{:else if opcionesSelect[campo.key]}<select disabled={!puedeEditar} bind:value={perfil[campo.key]}><option value="">Seleccione</option>{#each opcionesSelect[campo.key] as option}<option value={option}>{option}</option>{/each}</select>
						{:else}<input disabled={!puedeEditar} bind:value={perfil[campo.key]} />{/if}
					</label>{/each}
				</div></section>
			{/each}</div>
			<aside class="panel scope-sidebar"><div class="panel-heading"><div><h3>Sedes</h3><p>Relaciona las sedes para asignar el alcance de actividades y evidencias.</p></div></div><div class="site-list">{#each sedes as sede (sede.id)}<span class="site-chip">{sede.nombre}{#if sede.ciudad}<small> · {sede.ciudad}</small>{/if}</span>{:else}<p class="empty">Todavía no se han registrado sedes.</p>{/each}</div><div class="form-grid site-form"><label>Nombre de sede<input disabled={!puedeEditar} bind:value={formSede.nombre} /></label><label>Ciudad<input disabled={!puedeEditar} bind:value={formSede.ciudad} /></label><label>Departamento<input disabled={!puedeEditar} bind:value={formSede.departamento} /></label><label>Dirección<input disabled={!puedeEditar} bind:value={formSede.direccion} /></label><button disabled={!puedeEditar} class="button secondary" onclick={guardarSede}><Plus size={15} /> Agregar sede</button></div></aside></div>
			<div class="actions"><button class="button primary" disabled={!puedeEditar || guardando} onclick={guardarPerfil}>{guardando ? 'Guardando…' : 'Guardar generalidades'}</button><span class="quiet">Los cambios quedan registrados en la auditoría del centro.</span></div>
		{:else if tab === 'resumen'}
			<section class="view-heading"><div><div class="eyebrow">VISTA GENERAL · {vigencia}</div><h2>Desempeño del sistema integrado</h2><p>Requisitos, evidencias aprobadas, alertas y avance de indicadores.</p></div><span class="badge muted-badge">{sedes.find((item) => item.id === sedeFiltro)?.nombre ?? 'Todas las sedes'}</span></section>
			<div class="kpis"><article><span>Requisitos con evidencia</span><strong>{cobertura}%</strong><small>{requisitosCumplen} cumplen · {requisitos.length} requisitos en catálogo</small></article><article><span>Evidencias de la vigencia</span><strong>{evidenciasVigencia}</strong><small>{evidencias.filter((item) => item.estado === 'APROBADA').length} aprobadas · {evidencias.filter((item) => item.estado === 'CARGADA').length} por revisar</small></article><article><span>Alertas del cronograma</span><strong>{actividadesPorVencer}</strong><small>Actividades vencidas o por gestionar</small></article><article><span>Indicadores pendientes</span><strong>{indicadoresPendientes}</strong><small>Sin dato registrado para {mesNombre(mes)}</small></article></div>
			<div class="dashboard-grid"><section class="panel"><div class="panel-heading"><div><h3>Desempeño por elemento</h3><p>Proporción de requisitos respaldados por evidencia.</p></div></div><div class="element-list">{#each elementos as elemento (elemento)}{@const group = requisitosDeProceso(elemento)}{@const complete = group.filter((item) => ['CUMPLE', 'PARCIAL'].includes(estadoRequisito(item.id))).length}<button onclick={() => { filtroElemento = elemento; void abrirTab('requisitos'); }}><span class="element-number">{elemento}</span><span class="element-info"><b>Elemento {elemento}</b><small>{complete} de {group.length} requisitos con soporte</small><span class="meter"><i style={`width:${group.length ? (complete / group.length) * 100 : 0}%`}></i></span></span><ChevronRight size={16} /></button>{/each}</div></section><section class="panel"><div class="panel-heading"><div><h3>Consolidado por norma</h3><p>Referencias normativas aplicadas al catálogo.</p></div></div><div class="norm-summary">{#each normasDisponibles as code (code)}{@const count = requisitos.filter((item) => item.normas?.some((rel: any) => rel.norma_codigo === code)).length}<div><span>{resumenNorma(code)}</span><b>{count}</b></div>{/each}</div></section></div>
			<div class="dashboard-grid"><section class="panel"><div class="panel-heading"><div><h3>Alertas del cronograma</h3><p>Fechas que necesitan seguimiento.</p></div><button class="text-link" onclick={() => abrirTab('cronograma')}>Ver cronograma <ArrowUpRight size={14} /></button></div>{#each cronograma.filter((item) => !['EJECUTADA', 'CANCELADA'].includes(item.estado)).slice(0, 6) as item (item.id)}<div class="alert-row"><span class:danger={new Date(item.fecha_programada) < new Date(`${fechaHoy()}T00:00:00`)} class="alert-dot"></span><div><strong>{item.actividad}</strong><small>{fechaHumana(item.fecha_programada)} · {item.responsable || 'Sin responsable'}</small></div></div>{:else}<p class="empty">No hay alertas activas.</p>{/each}</section><section class="panel"><div class="panel-heading"><div><h3>Requisitos sin evidencia</h3><p>Prioriza los requisitos que aún no tienen soporte.</p></div><button class="text-link" onclick={() => { filtroRequisito = 'SIN_EVIDENCIA'; void abrirTab('requisitos'); }}>Ver requisitos <ArrowUpRight size={14} /></button></div>{#each requisitosSinEvidencia.slice(0, 8) as item (item.id)}<div class="alert-row"><span class="alert-dot empty-dot"></span><div><strong>{item.codigo} · {item.nombre}</strong><small>Elemento {item.elemento || 'HSEQ'} · {item.frecuencia || 'Frecuencia sin definir'}</small></div><span class="inline-actions"><button disabled={!puedeCargar} class="text-link" onclick={() => prepararCargaRequisito(item)}>Cargar</button><button disabled={!puedeEditar} class="text-link" onclick={() => prepararAsignacionRequisito(item)}>Asignar</button></span></div>{:else}<p class="empty">Todos los requisitos tienen soportes asociados.</p>{/each}</section></div>
			<section class="panel"><div class="panel-heading"><div><h3>Últimas evidencias cargadas</h3><p>Registros recientes para {vigencia}.</p></div><button class="text-link" onclick={() => abrirTab('registro')}>Abrir historial <ArrowUpRight size={14} /></button></div><div class="table-wrap"><table><thead><tr><th>Fecha</th><th>Actividad / soporte</th><th>Requisitos relacionados</th><th>Estado</th></tr></thead><tbody>{#each ultimasEvidencias as item (item.id)}<tr><td>{fechaHumana(item.fecha_ejecucion ?? item.created_at)}</td><td><strong>{item.actividad}</strong><small>{item.responsable || 'Sin responsable'}</small></td><td>{item.requisitos?.map((link: any) => link.requisito?.codigo).join(', ') || 'Sin requisito relacionado'}</td><td><span class={`state state-${item.estado.toLowerCase()}`}>{item.estado.replaceAll('_', ' ')}</span></td></tr>{:else}<tr><td colspan="4" class="empty">Aún no hay evidencias.</td></tr>{/each}</tbody></table></div></section>
		{:else if tab === 'requisitos'}
			<section class="view-heading"><div><div class="eyebrow">CATÁLOGO BASE + REQUISITOS PROPIOS</div><h2>Requisitos</h2><p>{requisitosFiltrados.length} de {requisitos.length} requisitos. Una evidencia puede respaldar varios requisitos y cada ítem se evalúa por separado.</p></div><button class="button primary" onclick={() => mostrarFormReq = !mostrarFormReq}><Plus size={15} /> {mostrarFormReq ? 'Cerrar formulario' : 'Agregar requisito'}</button></section>
			<section class="panel filters"><label class="search"><Search size={16} /><input bind:value={qRequisito} placeholder="Buscar requisito, código o numeral" /></label><label>Elemento<select bind:value={filtroElemento}><option value="">Todos</option>{#each elementos as elemento}<option value={elemento}>{elemento}</option>{/each}</select></label><label>Norma<select bind:value={filtroNorma}><option value="">Todas</option>{#each normasDisponibles as code}<option value={code}>{resumenNorma(code)}</option>{/each}</select></label><label>Estado<select bind:value={filtroRequisito}><option value="">Todos</option>{#each resultados as option}<option value={option.value}>{option.label}</option>{/each}</select></label></section>
			<section class="catalog-list">{#each requisitosFiltrados as item (item.id)}{@const links = evidencias.flatMap((e: any) => e.requisitos ?? []).filter((link: any) => link.requisito_id === item.id)}{@const total = item.items?.length ?? 0}{@const cubiertos = links.filter((link: any) => link.item?.id && ['CUMPLE', 'NO_APLICA'].includes(link.veredicto)).length}<details class="requirement-row"><summary class="req-summary"><span class="req-code"><strong>{item.codigo}</strong><small>{item.elemento || 'HSEQ'} · {item.numeral || '—'}</small></span><span class="req-summary-main"><span class="req-heading"><span><b>{item.nombre}</b><small>{item.descripcion || 'Sin descripción'}</small></span>{#if item.personalizado}<span class="tag local-tag">Propio</span>{/if}</span><span class="req-meter"><span class="meter"><i style={`width:${total ? Math.min(100, cubiertos / total * 100) : 0}%`}></i></span><small>{cubiertos} de {total} evidencias aprobadas</small></span></span><span class={`state state-${estadoRequisito(item.id).toLowerCase()}`}>{nombreEstado(estadoRequisito(item.id))}<ChevronRight size={15} /></span></summary><div class="req-body"><div class="norm-tags">{#each item.normas ?? [] as relation (`${relation.norma_codigo}`)}<span>{resumenNorma(relation.norma_codigo)} · {relation.referencia || relation.numeral || ''}</span>{/each}</div><div class="req-meta"><span>Frecuencia: <b>{item.frecuencia || 'Sin definir'}</b></span><span>Tipo sugerido: <b>{item.tipo_evidencia || 'Sin definir'}</b></span></div><div class="expected-list">{#each item.items ?? [] as expected (expected.id)}{@const itemLinks = links.filter((link: any) => link.item?.id === expected.id)}{@const hasApproval = itemLinks.some((link: any) => ['CUMPLE', 'NO_APLICA'].includes(link.veredicto))}<div class="expected-row"><span class:covered={hasApproval}><Check size={14} /><span>{expected.nombre}<small>{itemLinks.length ? nombreEstado(itemLinks[0].veredicto) : 'Sin soporte vinculado'}</small></span></span><span class="inline-actions"><button disabled={!puedeCargar} class="button secondary small" onclick={() => prepararCargaRequisito(item, expected)}>Cargar</button><button disabled={!puedeEditar} class="button secondary small" onclick={() => prepararAsignacionRequisito(item, expected)}>Asignar</button></span></div>{:else}<p class="empty">Este requisito no tiene evidencias esperadas definidas.</p>{/each}</div><div class="req-actions"><button disabled={!puedeCargar} class="button primary small" onclick={() => prepararCargaRequisito(item)}><FileUp size={14} /> Cargar evidencia</button><button disabled={!puedeEditar} class="button secondary small" onclick={() => prepararAsignacionRequisito(item)}><UsersRound size={14} /> Asignar evidencia</button><button class="button secondary small" onclick={() => { formAct.requisito_id = item.id; formAct.actividad ||= `Actividad asociada a ${item.codigo}`; void abrirTab('cronograma'); }}><CalendarDays size={14} /> Programar actividad</button></div></div></details>{:else}<p class="empty">No hay requisitos con esos filtros.</p>{/each}</section>
			{#if mostrarFormReq}<section class="panel" id="nuevo-requisito"><div class="panel-heading"><div><div class="eyebrow">CATÁLOGO LOCAL</div><h3>Agregar requisito propio</h3><p>Clientes, contratos o normas nuevas; queda aislado en la empresa.</p></div></div><div class="form-grid"><label>Código<input disabled={!puedeEditar} bind:value={formReq.codigo} placeholder="Se genera automáticamente si queda vacío" /></label><label>Elemento<input disabled={!puedeEditar} bind:value={formReq.elemento} /></label><label>Numeral<input disabled={!puedeEditar} bind:value={formReq.numeral} /></label><label>Frecuencia<input disabled={!puedeEditar} bind:value={formReq.frecuencia} /></label><label class="wide">Nombre del requisito<input disabled={!puedeEditar} bind:value={formReq.nombre} required /></label><label class="wide">Qué exige<textarea disabled={!puedeEditar} rows="3" bind:value={formReq.descripcion}></textarea></label><label>Tipo de evidencia sugerido<input disabled={!puedeEditar} bind:value={formReq.tipo_evidencia} /></label><label>Normas y numerales<input disabled={!puedeEditar} bind:value={formReq.normas} placeholder="Q:5.2, D:2.2.4.6.5" /></label><label class="wide">Evidencias esperadas <small>Una por línea. Cada línea se califica por separado.</small><textarea disabled={!puedeEditar} rows="4" bind:value={formReq.items}></textarea>{#if formReq.items.trim()}<ol class="expected-editor-preview">{#each formReq.items.split("\n").map((name) => name.trim()).filter(Boolean) as evidence}<li>{evidence}</li>{/each}</ol>{/if}</label><button class="button primary" disabled={!puedeEditar || guardando} onclick={guardarRequisito}>Guardar requisito</button></div></section>{/if}
		{:else if tab === 'asignaciones'}
			<section class="view-heading"><div><div class="eyebrow">SOLICITUD Y SEGUIMIENTO POR FRECUENCIA</div><h2>Asignaciones de actividades</h2><p>Solicita documentos por responsable y sede, con la frecuencia definida.</p></div><span class="badge"><UsersRound size={14} /> {asignaciones.length} asignaciones</span></section>
			<div class="assignment-create-grid" class:assignment-editing={Boolean(editandoAsignacion)}><section class="panel"><div class="panel-heading"><div><h3>{editandoAsignacion ? 'Editar asignación' : 'Nueva asignación'}</h3><p>Las solicitudes pueden llegar a la app móvil y conservar su notificación en la plataforma.</p></div>{#if editandoAsignacion}<button class="button secondary" onclick={() => { editandoAsignacion = ''; recipients = []; }}>Cancelar edición</button>{/if}</div><div class="form-grid">
					<fieldset class="wide requirement-picker assignment-requirement-picker"><legend>Requisitos relacionados · {requisitosAsignacion.length} seleccionados</legend>
						<label class="search"><Search size={14} /><input bind:value={qRequisitoAsignacion} placeholder="Buscar por código, numeral o descripción" /></label>
						<div class="requirement-options assignment-requirement-options">{#each requisitosAsignacionFiltrados as item (item.id)}<label class="requirement-option assignment-requirement-option" class:is-selected={requisitosAsignacion.includes(item.id)}><input disabled={!puedeEditar} type="checkbox" checked={requisitosAsignacion.includes(item.id)} onchange={() => toggleRequisitoAsignacion(item.id)} /><span><strong>{item.codigo} · {item.nombre}</strong><small>{item.elemento || 'HSEQ'} · {item.numeral || 'Sin numeral'}</small></span></label>{:else}<small>No hay requisitos que coincidan con la búsqueda.</small>{/each}</div>
						{#if requisitosAsignacionSeleccionados.length}<section class="assignment-evidence-selection"><div class="assignment-evidence-intro"><strong>Evidencias solicitadas</strong><small>Marca las específicas; sin marcas se solicita el requisito completo.</small></div>{#each requisitosAsignacionSeleccionados as req (req.id)}<section class="assignment-evidence-group"><div class="assignment-evidence-group-heading"><strong>{req.codigo} · {req.nombre}</strong><button class="text-link" onclick={() => toggleRequisitoAsignacion(req.id)}>Quitar requisito</button></div><div class="assignment-evidence-options">{#each req.items ?? [] as evidence (evidence.id)}<label class="assignment-evidence-option" class:is-selected={itemsAsignacion[req.id]?.includes(evidence.id) ?? false}><input disabled={!puedeEditar} type="checkbox" checked={itemsAsignacion[req.id]?.includes(evidence.id) ?? false} onchange={() => toggleItemAsignacion(req.id, evidence.id)} /><span><strong>{evidence.nombre}</strong></span></label>{/each}</div></section>{/each}</section>{/if}
					</fieldset>
					<label>Actividad<input disabled={!puedeEditar} bind:value={formAsignacion.actividad} placeholder="Ej. Enviar soporte de inspección" /></label>
					<label>Evidencia que requieres<input disabled={!puedeEditar} bind:value={formAsignacion.documento} list="cm-hseq-historial-documentos" /></label><datalist id="cm-hseq-historial-documentos">{#each sugerenciasAsignacion.documentos as item (item)}<option value={item}></option>{/each}</datalist>
					<label>Formato o código<input disabled={!puedeEditar} bind:value={formAsignacion.codigo_formato} list="cm-hseq-historial-formatos" /></label><datalist id="cm-hseq-historial-formatos">{#each sugerenciasAsignacion.formatos as item (item)}<option value={item}></option>{/each}</datalist>
					<label>Vigencia<input type="number" bind:value={vigencia} onchange={cambiarVigencia} /></label>
					<label>Frecuencia<select disabled={!puedeEditar} bind:value={formAsignacion.frecuencia}>{#each frecuenciasAsignacion as frequency}<option value={frequency.value}>{frequency.label}</option>{/each}</select></label>
					<label>Fecha límite<input disabled={!puedeEditar} type="date" bind:value={formAsignacion.fecha_limite} /></label>
					<label>Medio de entrega<select disabled={!puedeEditar} bind:value={formAsignacion.medio_entrega}><option value="APLICACION_MOVIL">Aplicación móvil</option><option value="CORREO">Correo electrónico</option><option value="WHATSAPP">WhatsApp</option><option value="ONEDRIVE">Carpeta de OneDrive</option><option value="FISICO">Físico en oficina HSEQ</option></select></label>
					<label>Quién solicita<input disabled={!puedeEditar} bind:value={formAsignacion.solicitante} list="cm-hseq-historial-solicitantes" /></label><datalist id="cm-hseq-historial-solicitantes">{#each sugerenciasAsignacion.solicitantes as item (item)}<option value={item}></option>{/each}</datalist>
					<label class="wide">Instrucciones adicionales<textarea disabled={!puedeEditar} rows="2" bind:value={formAsignacion.instrucciones}></textarea></label>
					<div class="wide recipient-target"><strong>Destinatarios</strong>
<label>Asignar a<select bind:value={assignmentTarget}><option value="ALL">Todos los conductores y personal administrativo</option><option value="ADMIN_AREA">Área administrativa</option><option value="ADMIN_SPECIFIC">Personal específico (sin importar el área)</option><option value="ALL_DRIVERS">Todos los conductores</option><option value="DRIVER_SPECIFIC">Conductores específicos</option><option value="DRIVER_SITE">Conductores por sede</option></select></label>
{#if assignmentTarget === 'ADMIN_AREA'}<label>Área<select bind:value={assignmentArea}><option value="">Selecciona un área</option>{#each [...new Set(responsables.usuarios.flatMap(areasDeUsuario))].sort() as area}<option value={area}>{area.replaceAll('_', ' ')}</option>{/each}</select></label>{#if assignmentArea}<small>{responsables.usuarios.filter((person) => areasDeUsuario(person).includes(assignmentArea)).length} personas activas en esta área.</small>{/if}
{:else if assignmentTarget === 'ADMIN_SPECIFIC'}<label>Buscar personal<input bind:value={recipientSearch} placeholder="Nombre o área" /></label><div class="recipient-options">{#each responsables.usuarios.filter((person) => (person.nombre + ' ' + areasDeUsuario(person).join(' ')).toLowerCase().includes(recipientSearch.toLowerCase())).slice(0, 150) as person (person.id)}<label><input disabled={!puedeEditar} type="checkbox" checked={selectedAdminIds.includes(person.id)} onchange={() => toggleAdminSelection(person.id)} /><span>{person.nombre}<small>{areasDeUsuario(person).join(', ') || 'Sin área registrada'}</small></span></label>{/each}{#if !responsables.usuarios.length}<small>No hay personal administrativo activo.</small>{/if}</div>
{:else if assignmentTarget === 'ALL'}<small>Se incluirán {responsables.conductores.length} conductores y {responsables.usuarios.length} personas administrativas activas.</small>
{:else if assignmentTarget === 'ALL_DRIVERS'}<small>Se incluirán los {responsables.conductores.length} conductores activos.</small>
{:else if assignmentTarget === 'DRIVER_SPECIFIC'}<label>Buscar conductor<input bind:value={recipientSearch} placeholder="Nombre o apellido" /></label><div class="recipient-options">{#each responsables.conductores.filter((person) => (person.nombre + ' ' + (person.apellido ?? '')).toLowerCase().includes(recipientSearch.toLowerCase())).slice(0, 200) as person (person.id)}<label><input disabled={!puedeEditar} type="checkbox" checked={selectedDriverIds.includes(person.id)} onchange={() => toggleDriverSelection(person.id)} /><span>{person.nombre} {person.apellido ?? ''}<small>{person.sede_trabajo ?? 'Sin sede'}</small></span></label>{/each}{#if !responsables.conductores.length}<small>No hay conductores activos.</small>{/if}</div>
{:else}<label>Sede<select bind:value={assignmentSite}><option value="">Selecciona una sede</option><option value="Yopal">YOPAL</option><option value="Villanueva">VILLANUEVA</option></select></label>{#if assignmentSite}<small>{responsables.conductores.filter((person) => normalizarSedePESV(person.sede_trabajo) === normalizarSedePESV(assignmentSite)).length} conductores activos en esta sede.</small>{/if}{/if}
<div class="button-row"><button class="button secondary small" onclick={addSelectedRecipients}><Plus size={14} /> Agregar destinatarios</button></div>
{#if recipients.length}<div class="recipient-selection"><strong>{recipients.length} destinatarios agregados</strong><div class="recipient-selected-list">{#each recipients as recipient, i (recipient.tipo + recipient.id)}<span class="recipient-chip">{recipient.nombre}{recipient.sede_nombre ? ' · ' + recipient.sede_nombre : ''}<button disabled={!puedeEditar} class="icon-button remove" aria-label="Quitar destinatario" onclick={() => removeRecipient(i)}>×</button></span>{/each}</div></div>{/if}</div><button class="button primary" disabled={!puedeEditar || guardando} onclick={guardarAsignacion}>Guardar asignación</button></div></section>
				<aside class="panel assignment-preview"><div class="panel-heading"><div><div class="eyebrow">VISTA PREVIA</div><h3>Solicitud para enviar</h3><p>Revisa el resumen antes de guardar y compartir.</p></div><ClipboardCheck size={18} /></div><dl><dt>Requisitos</dt><dd>{requisitosAsignacionSeleccionados.map((item) => item.codigo).join(' · ') || 'Selecciona al menos uno'}</dd><dt>Actividad y documento</dt><dd>{formAsignacion.actividad || 'Describe la actividad'}<small>{formAsignacion.documento || 'Documento pendiente de definir'}</small></dd><dt>Entrega</dt><dd>{formAsignacion.fecha_limite ? fechaHumana(formAsignacion.fecha_limite) : 'Sin fecha límite'} · {nombreMedioEntrega(formAsignacion.medio_entrega)}</dd><dt>Frecuencia</dt><dd>{frecuenciasAsignacion.find((frequency) => frequency.value === formAsignacion.frecuencia)?.label} · {vigencia}</dd><dt>Destinatarios</dt><dd>{recipients.filter((recipient) => recipient.nombre || recipient.id).map((recipient) => recipient.nombre || 'Responsable sin elegir').join(', ') || 'Agrega una persona o conductor'}<small>{recipients.flatMap((recipient) => recipient.sede_ids).length} sedes vinculadas</small></dd></dl><div class="preview-note">{formAsignacion.instrucciones || 'Las instrucciones adicionales aparecerán en el mensaje de solicitud.'}</div></aside></div>
			<section class="panel"><div class="panel-heading"><div><h3>Seguimiento de asignaciones</h3><p>Entregas recibidas frente a las esperadas para cada persona y periodo.</p></div><label>Estado<select bind:value={filtroAsignacion}><option value="TODAS">Todos</option><option value="PENDIENTE">Pendiente</option><option value="SOLICITADA">Solicitada</option><option value="RECIBIDA">Recibida</option><option value="POR_REVISAR">Por revisar</option><option value="APROBADA">Aprobada</option><option value="REQUIERE_AJUSTE">Requiere ajuste</option></select></label></div>{#each asignacionesFiltradas as item (item.id)}{@const progress = avanceAsignacion(item)}<details class="assignment-card">
				<summary class="assignment-summary">
					<div class="assignment-summary-title"><span class="tag">{(item.requisitos ?? []).map((link: any) => link.requisito?.codigo).filter(Boolean).join(' · ') || item.requisito?.codigo || 'Sin requisito'}</span><h3>{item.documento}</h3></div>
					<p>{item.actividad} · {frecuenciasAsignacion.find((frequency) => frequency.value === item.frecuencia)?.label ?? item.frecuencia ?? 'Una vez al mes'} · entrega {fechaHumana(item.fecha_limite)}</p>
					<span class="assignment-summary-meta"><strong>{progress.entregados}/{progress.proyectados}</strong> entregadas frente a proyectadas · {item.destinatarios?.filter((recipient: any) => !recipient.retirado_at).length ?? 0} destinatarios activos</span><ChevronRight size={16} />
				</summary>
				<ul class="assignment-recipient-list" aria-label="Destinatarios de la asignación">
					{#each item.destinatarios as recipient (recipient.id)}{@const recipientProgress = avanceDestinatario(recipient)}
						<li class="recipient-followup">
							<div class="recipient-name"><UsersRound size={16} /><span><strong>{recipient.destinatario_nombre || (recipient.destinatario_tipo === 'CONDUCTOR' ? 'Conductor' : 'Responsable')}</strong>{#if recipient.retirado_at}<small class="recipient-retired">Destinatario retirado</small>{/if}<small>{recipient.sede?.nombre ?? 'Todas las sedes'}</small><span class="recipient-progress"><b>{recipientProgress.entregados}/{recipientProgress.proyectados}</b> entregadas de {recipientProgress.proyectados} proyectadas</span><span class="progress-track" role="meter" aria-label={`Avance de entregas de ${recipient.destinatario_nombre || 'destinatario'}`} aria-valuemin="0" aria-valuemax="100" aria-valuenow={recipientProgress.porcentaje}><i style={`width:${recipientProgress.porcentaje}%`}></i></span><small>{recipientProgress.aprobados} aprobadas · {recipientProgress.porRevisar} por revisar · {recipientProgress.ajustes} requieren ajuste · {recipientProgress.pendientes} pendientes{recipientProgress.noAplica ? ` · ${recipientProgress.noAplica} no aplican` : ''}</small></span></div>
							<div class="recipient-periods"><div class="followup-list">{#each recipient.seguimientos as followup (followup.id)}<div class="followup-period"><div class="followup-period-heading"><strong>{followup.periodo_nombre ?? mesNombre(followup.mes)}</strong>{#if followup.evidencia_id}<button type="button" class="text-link" onclick={() => evidenciaAbierta = followup.evidencia_id}>Ver entrega</button>{/if}</div><div class="followup-period-controls"><select disabled={!puedeEditar || !!recipient.retirado_at} bind:value={followupDrafts[followup.id].estado}><option value="PENDIENTE">Pendiente</option><option value="SOLICITADA">Solicitada</option><option value="RECIBIDA">Recibida</option><option value="POR_REVISAR">Por revisar</option><option value="APROBADA">Aprobada</option><option value="REQUIERE_AJUSTE">Requiere ajuste</option><option value="NO_APLICA">No aplica</option></select><button disabled={!puedeEditar} class="text-link" onclick={() => guardarSeguimiento(item, recipient, followup)}>Guardar</button></div></div>{/each}</div></div>
							<div class="send-links"><a class="channel-button channel-email" href={correoManual(item, recipient)}><Mail size={15} /> Correo</a><a class="channel-button channel-whatsapp" target="_blank" rel="noopener noreferrer" href={whatsappManual(item, recipient)}><svg class="whatsapp-mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg> WhatsApp</a></div>
						</li>
					{/each}
				</ul>
				<footer class="assignment-card-actions"><button type="button" disabled={!puedeEditar} class="button secondary small" onclick={() => editarAsignacion(item)}>Editar asignación</button><button type="button" class="button secondary small" onclick={() => exportarHistorial()}>Exportar lista</button><button type="button" disabled={!puedeEditar} class="button secondary small" onclick={() => retirarAsignacion(item)}>Retirar asignación</button></footer>
			</details>{:else}<p class="empty">No hay asignaciones para esta vigencia.</p>{/each}</section>
		{:else if tab === 'cronograma'}
			<section class="view-heading"><div><div class="eyebrow">PLANEACIÓN, EJECUCIÓN E HISTORIAL</div><h2>Cronograma de actividades</h2><p>Programa actividades únicas o periódicas y conserva cada gestión y cambio de fecha.</p></div><label>Avisar con<select bind:value={avisoDias}><option>3</option><option>7</option><option>15</option><option>30</option></select><small>días</small></label></section>
			<section class="panel"><div class="panel-heading"><div><h3>Programar actividad</h3><p>Las personas asignadas reciben avisos dentro de la app.</p></div></div><div class="form-grid"><label class="wide">Actividad<input disabled={!puedeEditar} bind:value={formAct.actividad} /></label><label>Requisito relacionado<select disabled={!puedeEditar} bind:value={formAct.requisito_id}><option value="">Opcional</option>{#each requisitos as item}<option value={item.id}>{item.codigo} · {item.nombre}</option>{/each}</select></label><label>Programa o plan<input disabled={!puedeEditar} bind:value={formAct.programa} placeholder="Ej. HSEQ-PL-01" /></label><label>Fecha programada<input disabled={!puedeEditar} type="date" bind:value={formAct.fecha_programada} /></label><label>Periodicidad<select disabled={!puedeEditar} bind:value={formAct.periodicidad}>{#each periodicidades as option}<option value={option}>{option === 'UNICA' ? 'Única' : option}</option>{/each}</select></label>{#if formAct.periodicidad !== 'UNICA'}<label>Repetir hasta<input disabled={!puedeEditar} type="date" bind:value={formAct.repetir_hasta} /></label>{/if}<label>Responsable en la app<select disabled={!puedeEditar} bind:value={formAct.responsable_usuario_id}><option value="">Sin notificación individual</option>{#each responsables.usuarios as person}<option value={person.id}>{person.nombre} · {person.correo}</option>{/each}</select></label><label>Responsable / equipo<input disabled={!puedeEditar} bind:value={formAct.responsable} placeholder="Nombre o equipo" /></label><label class="wide">Sedes<select multiple size="3" onchange={(event) => escogerSede(event, 'actividad')}>{#each sedes as site}<option value={site.id} selected={sedesAct.includes(site.id)}>{site.nombre}</option>{/each}</select></label><label class="wide">Observaciones<input disabled={!puedeEditar} bind:value={formAct.observacion} /></label><button class="button primary" disabled={!puedeEditar || guardando} onclick={crearActividad}>Programar actividad</button></div></section>
			<section class="panel schedule-controls"><div class="panel-heading"><div><h3>Programadas y ejecutadas por mes</h3><p>Selecciona una actividad para registrar ejecución, reprogramación y seguimiento.</p></div><div class="actions-inline"><select bind:value={mesCronograma} onchange={() => hseqApi.cronograma(vigencia, mesCronograma || undefined).then((rows) => { cronograma = rows; initActivityDrafts(rows); })}><option value="0">Todos los meses</option>{#each periodos as label, i}<option value={i + 1}>{label}</option>{/each}</select><select bind:value={filtroActividad}><option value="TODAS">Todos los estados</option>{#each estadoActividad as status}<option value={status}>{status.replaceAll('_', ' ')}</option>{/each}</select><button class="button secondary small" onclick={exportarCronograma}><Download size={14} /> Cronograma CSV</button></div></div></section>
			<section class="panel schedule-matrix-panel"><div class="panel-heading"><div><h3>Programación y ejecución por mes</h3><p>La matriz sigue el plan de trabajo: una fila por actividad, con lo programado (P) y lo ejecutado (E) en cada mes.</p></div><span class="state state-pendiente">{cronogramaMatriz.length} actividades</span></div><div class="schedule-matrix-scroll"><table class="schedule-matrix"><thead><tr><th>Actividad / programa</th>{#each periodos as month}<th>{month.slice(0, 3)}</th>{/each}<th>Total anual</th></tr></thead><tbody>{#each cronogramaMatriz as row (row.key)}<tr><th scope="row"><strong>{row.actividad}</strong><small>{row.programa || 'Sin programa'}{row.requisito ? ` · ${row.requisito}` : ''}{row.responsable ? ` · ${row.responsable}` : ''}</small></th>{#each row.meses as cell, index}<td aria-label={`${periodos[index]}: ${cell.programadas} programadas, ${cell.ejecutadas} ejecutadas`}><span class="schedule-matrix-cell"><span class:has-value={cell.programadas > 0} class="matrix-planned">P <b>{cell.programadas || '—'}</b></span><span class:has-value={cell.ejecutadas > 0} class="matrix-done">E <b>{cell.ejecutadas || '—'}</b></span></span></td>{/each}<td><span class="schedule-matrix-cell matrix-total"><span class="matrix-planned">P <b>{row.totalProgramadas}</b></span><span class="matrix-done">E <b>{row.totalEjecutadas}</b></span></span></td></tr>{:else}<tr><td colspan="14" class="matrix-empty">No hay actividades programadas para esta vigencia.</td></tr>{/each}</tbody></table></div><div class="chart-legend matrix-legend"><span><i class="planned-key"></i> Programadas</span><span><i></i> Ejecutadas</span><small>Una actividad cancelada deja de contar como programada.</small></div></section>
			<section class="panel table-panel"><div class="schedule-table-head"><span>Fecha</span><span>Actividad</span><span>Responsable / sede</span><span>Estado</span><span></span></div><div class="schedule-list">{#each actividadesFiltradas as item (item.id)}{@const draft = activityDrafts[item.id]}<details class="schedule-row"><summary><span class="schedule-date">{fechaHumana(item.fecha_programada)}</span><span class="schedule-name"><strong>{item.actividad}</strong><small>{item.requisito?.codigo ?? 'Sin requisito'} · {item.programa || 'HSEQ / PESV'}</small></span><span class="schedule-owner">{item.responsable || 'Sin responsable'}<small>{item.sedes?.map((s: any) => s.sede.nombre).join(', ') || item.sede || 'Sin sede'}</small></span><span class={`state state-${item.estado.toLowerCase()}`}>{item.estado.replaceAll('_', ' ')}</span><ChevronRight size={15} /></summary><div class="schedule-detail">{#if item.requisito}<span class="tag">{item.requisito.codigo} · {item.requisito.nombre}</span>{/if}<div class="form-grid compact-grid"><label>Estado<select disabled={!puedeEditar} bind:value={draft.estado}>{#each estadoActividad as status}<option value={status}>{status.replaceAll('_', ' ')}</option>{/each}</select></label><label>Fecha de ejecución<input disabled={!puedeEditar} type="date" bind:value={draft.fecha_ejecucion} /></label>{#if draft.estado === 'REPROGRAMADA'}<label>Nueva fecha<input disabled={!puedeEditar} type="date" bind:value={draft.nueva_fecha} /></label>{/if}<label>Observación<input disabled={!puedeEditar} bind:value={draft.observacion} /></label><button disabled={!puedeEditar} class="button secondary small" onclick={() => actualizarActividad(item)}>Guardar gestión</button></div><details class="activity-history"><summary>Historial de seguimiento ({item.historial?.length ?? 0})</summary>{#each item.historial ?? [] as history (history.id)}<p>{fechaHumana(history.created_at)} · {history.estado.replaceAll('_', ' ')} · {history.observacion || 'Sin observación'}</p>{/each}</details></div></details>{:else}<p class="empty">No hay actividades programadas para este periodo.</p>{/each}</div></section>
		{:else if tab === 'cargar'}
			<section class="view-heading"><div><div class="eyebrow">ARCHIVO Y TRAZABILIDAD</div><h2>Cargue de evidencias</h2><p>Una evidencia puede cerrar requisitos múltiples; cada soporte esperado conserva su propia revisión.</p></div><span class="badge"><ShieldCheck size={14} /> Almacenamiento privado</span></section>
			<section class="panel evidence-form"><div class="panel-heading"><div><h3>1 · Requisito y actividad</h3><p>Describe el soporte y vincúlalo con los requisitos y evidencias esperadas.</p></div></div><div class="form-grid"><label class="wide">Actividad realizada<input disabled={!puedeCargar} bind:value={formEv.actividad} placeholder="Ej. Inspección de vehículos del trimestre" /></label><label>Fecha de ejecución<input disabled={!puedeCargar} type="date" bind:value={formEv.fecha_ejecucion} /></label><label>Tipo de evidencia<input disabled={!puedeCargar} bind:value={formEv.tipo_evidencia} placeholder="Acta, informe, certificado…" /></label><fieldset class="wide requirement-picker assignment-requirement-picker"><legend>Requisitos relacionados · {requisitosEv.length} seleccionados</legend><p>Selecciona requisitos y las evidencias específicas que cubre este cargue.</p><label class="search"><Search size={14} /><input bind:value={qRequisitoCargue} placeholder="Buscar por código, numeral o descripción" /></label><div class="requirement-options assignment-requirement-options">{#each requisitos.filter((req) => `${req.codigo} ${req.numeral ?? ''} ${req.nombre} ${req.descripcion ?? ''}`.toLocaleLowerCase('es').includes(qRequisitoCargue.toLocaleLowerCase('es'))) as req (req.id)}<label class="requirement-option assignment-requirement-option" class:is-selected={requisitosEv.includes(req.id)}><input disabled={!puedeCargar} type="checkbox" checked={requisitosEv.includes(req.id)} onchange={() => alternarReq(req.id)} /><span><strong>{req.codigo} · {req.nombre}</strong><small>{req.items?.length ?? 0} evidencias esperadas</small></span></label>{:else}<small>No hay requisitos que coincidan con la búsqueda.</small>{/each}</div>{#if requisitosEv.length}<section class="assignment-evidence-selection"><div class="assignment-evidence-intro"><strong>Evidencias esperadas</strong><small>Selecciona solo las que respalda este archivo.</small></div>{#each requisitosEv as reqId (reqId)}{@const req = requisitos.find((item) => item.id === reqId)}<section class="assignment-evidence-group"><div class="assignment-evidence-group-heading"><strong>{req?.codigo} · {req?.nombre}</strong><button class="text-link" onclick={() => alternarReq(reqId)}>Quitar requisito</button></div>{#if req?.items?.length}<div class="assignment-evidence-options">{#each req.items as expected (expected.id)}<label class="assignment-evidence-option" class:is-selected={itemsEv[reqId]?.includes(expected.id) ?? false}><input disabled={!puedeCargar} type="checkbox" checked={itemsEv[reqId]?.includes(expected.id) ?? false} onchange={() => alternarItem(reqId, expected.id)} /><span><strong>{expected.nombre}</strong></span></label>{/each}</div>{:else}<p class="empty">Este requisito se vinculará de forma general.</p>{/if}</section>{/each}</section>{/if}</fieldset><div class="step-heading wide"><span>02</span><strong>Alcance y trazabilidad</strong><small>Indica sede, responsable y datos de referencia del soporte.</small></div><label class="wide">Sede<select disabled={!puedeCargar} multiple size="3" onchange={(event) => escogerSede(event, 'evidencia')}>{#each sedes as site}<option value={site.id} selected={sedesEv.includes(site.id)}>{site.nombre}</option>{/each}</select></label><label>Responsable<input disabled={!puedeCargar} bind:value={formEv.responsable} list="cm-hseq-historial-responsables" /></label><datalist id="cm-hseq-historial-responsables">{#each sugerenciasAsignacion.responsables as item (item)}<option value={item}></option>{/each}</datalist><label>Código del formato<input disabled={!puedeCargar} bind:value={formEv.codigo_formato} list="cm-hseq-historial-codigos-evidencia" placeholder="Ej. HSEQ-FR-15" /></label><datalist id="cm-hseq-historial-codigos-evidencia">{#each sugerenciasAsignacion.codigosFormato as item (item)}<option value={item}></option>{/each}</datalist><label class="wide">Descripción de la evidencia<textarea disabled={!puedeCargar} rows="3" bind:value={formEv.descripcion} placeholder="Qué demuestra, a quién cubre y cómo se verifica"></textarea></label><label class="wide">Ubicación alternativa<input disabled={!puedeCargar} bind:value={formEv.ubicacion} placeholder="Carpeta o enlace de referencia" /><small>Se guarda como respaldo en caso de que un archivo no abra.</small></label><div class="step-heading wide"><span>03</span><strong>Archivos de soporte</strong><small>Selecciona los documentos que se almacenarán con esta evidencia.</small></div><label class="wide upload-zone"><FileUp size={20} /><strong>Seleccionar archivos</strong><input disabled={!puedeCargar} type="file" multiple onchange={seleccionarArchivos} /><small>Máximo 50 MB por archivo. Carga directa a almacenamiento privado.</small>{#each archivosEv as file (keyArchivo(file))}<div class="file-staged"><span>{file.name} · {bytesHumano(file.size)}</span><input aria-label={`Ubicación alternativa de ${file.name}`} placeholder="Ubicación de este archivo (opcional)" bind:value={archivoUbicacion[keyArchivo(file)]} /></div>{/each}</label><button class="button primary" disabled={!puedeCargar || guardando || !formEv.actividad.trim()} onclick={cargarEvidencia}>{guardando ? 'Guardando…' : 'Guardar evidencia'}</button></div></section>
			<section class="panel"><div class="panel-heading"><div><h3>Últimas evidencias</h3><p>Cada requisito y evidencia esperada conserva estado propio.</p></div><button class="button secondary small" onclick={exportarHistorial}><Download size={14} /> Historial CSV</button></div>{#each evidencias.slice(0, 15) as item (item.id)}<article class="evidence-record"><div class="evidence-head"><div><span class={`state state-${item.estado.toLowerCase()}`}>{item.estado.replaceAll('_', ' ')}</span><h3>{item.actividad}</h3><p>{fechaHumana(item.fecha_ejecucion ?? item.created_at)} · {item.responsable || 'Sin responsable'} · {item.sedes?.map((s: any) => s.sede.nombre).join(', ') || 'Sin sede'}</p></div><div class="evidence-actions"><button class="text-link" onclick={() => { filtroEvidencia = item.estado; void abrirTab('registro'); }}>Ver historial <ChevronRight size={14} /></button></div></div><p>{item.descripcion || 'Sin descripción adicional.'}</p><div class="linked-items">{#each item.requisitos ?? [] as link (link.id)}<div><span>{link.requisito?.codigo} · {link.requisito?.nombre}{#if link.item} / {link.item.nombre}{/if}</span><select disabled={!puedeEditar} bind:value={link.veredicto}>{#each resultados.slice(1) as result}<option value={result.value}>{result.label}</option>{/each}</select><input disabled={!puedeEditar} bind:value={link.observacion} placeholder="Observación del revisor" /><button disabled={!puedeEditar} class="button secondary small" onclick={() => guardarVeredicto(item, link)}>Guardar veredicto</button></div>{/each}</div><div class="files">{#each item.archivos ?? [] as file (file.id)}<button class="file-link" onclick={() => hseqApi.descargarArchivo(file.id)}><FileClock size={15} /> {file.nombre_archivo}<small>{bytesHumano(file.tamano_bytes)} · {file.ubicacion || file.mime_type}</small></button>{:else}<small>Sin archivos verificados.</small>{/each}</div></article>{:else}<p class="empty">Aún no hay evidencias cargadas.</p>{/each}</section>
		{:else if tab === 'registro'}
			<section class="view-heading"><div><div class="eyebrow">REGISTRO DE SOPORTES</div><h2>Historial de evidencias</h2><p>Filtra, exporta y consulta la trazabilidad de las evidencias de la vigencia.</p></div><div class="button-row"><button class="button secondary" onclick={exportarHistorial}><Download size={14} /> Historial CSV</button><button class="button secondary" onclick={exportarMatriz}><Download size={14} /> Matriz CSV</button><button class="button primary" onclick={exportarRespaldo}>Respaldo completo</button></div></section>
			<section class="panel filters"><label class="search"><Search size={16} /><input bind:value={qHistorial} placeholder="Buscar actividad o descripción" /></label><label>Sede<select bind:value={sedeFiltro}><option value="">Todas</option>{#each sedes as site}<option value={site.id}>{site.nombre}</option>{/each}</select></label><label>Estado<select bind:value={filtroEvidencia}><option value="TODAS">Todos</option><option value="CARGADA">Cargada</option><option value="APROBADA">Aprobada</option><option value="REQUIERE_AJUSTE">Requiere ajuste</option></select></label></section>
			<section class="history-groups">{#each evidenciasPorActividad as group (group.actividad)}
				{@const archivosGrupo = group.evidencias.reduce((total, item) => total + (item.archivos?.length ?? 0), 0)}
				<details class="history-activity" ontoggle={(event) => { if ((event.currentTarget as HTMLDetailsElement).open) void cargarVistasHistoria(group); }}><summary><span class="history-group-title"><strong>{group.actividad}</strong><small>{group.evidencias.length} entregas · {archivosGrupo} archivos · {[...new Set(group.evidencias.flatMap((item) => (item.requisitos ?? []).map((link: any) => link.requisito?.codigo).filter(Boolean)))].join(' · ') || 'Sin requisito relacionado'}</small></span><span class="history-group-state">{#each [...new Set(group.evidencias.map((item) => item.estado))] as state}<span class={`state state-${String(state).toLowerCase()}`}>{String(state).replaceAll('_', ' ')}</span>{/each}<ChevronRight size={16} /></span></summary>
				<div class="history-submissions">{#each group.evidencias as item (item.id)}
					<article class="history-submission"><header><div><strong>{fechaHumana(item.fecha_ejecucion ?? item.created_at)} · {item.responsable || 'Sin responsable'}</strong><small>{item.tipo_evidencia || item.codigo_formato || 'Evidencia'} · {item.sedes?.map((site: any) => site.sede.nombre).join(', ') || 'Sin sede'}</small></div><span class={`state state-${String(item.estado).toLowerCase()}`}>{String(item.estado).replaceAll('_', ' ')}</span></header>
						{#if item.descripcion}<p>{item.descripcion}</p>{/if}
						<div class="history-requirements">{#each item.requisitos ?? [] as link (link.id)}<span><b>{link.requisito?.codigo}</b> · {link.item?.nombre ?? link.requisito?.nombre} · {nombreEstado(link.veredicto)}</span>{:else}<span>Sin requisito relacionado</span>{/each}</div>
						<div class="history-files"><div class="history-files-heading"><strong>{item.archivos?.length ?? 0} adjuntos</strong><button class="button secondary small" onclick={() => { archivoGaleriaId = ''; evidenciaAbierta = item.id; }}><FileClock size={14} /> Ver galería y revisar</button></div>{#if item.archivos?.length}<div class="history-file-list">{#each item.archivos as file (file.id)}{@const vista = archivosConVista[item.id]?.find((candidate: any) => candidate.id === file.id)}<button class="history-file-tile" onclick={() => { archivoGaleriaId = file.id; evidenciaAbierta = item.id; }}>{#if file.mime_type?.startsWith('image/') && vista?.url}<img src={vista.url} alt="" loading="lazy" />{:else}<FileClock size={25} />{/if}<span>{file.nombre_archivo}<small>{bytesHumano(file.tamano_bytes)}</small></span></button>{/each}</div>{:else}<small>Sin archivos verificados.</small>{/if}{#if puedeEditar}<label class="history-add-file"><FileUp size={14} /> Agregar archivos<input type="file" multiple onchange={(event) => anexarArchivos(item.id, event)} /></label>{/if}</div>
						<div class="history-link-reviews">{#each item.requisitos ?? [] as link (link.id)}<div class="history-link-review"><strong>{link.requisito?.codigo} · {link.item?.nombre ?? link.requisito?.nombre}</strong><span class={`state state-${String(link.veredicto).toLowerCase()}`}>{nombreEstado(link.veredicto)}</span><select disabled={!puedeEditar} bind:value={link.veredicto}>{#each resultados.slice(1) as result}<option value={result.value}>{result.label}</option>{/each}</select><input disabled={!puedeEditar} bind:value={link.observacion} placeholder={link.veredicto === 'REQUIERE_AJUSTE' ? 'Motivo obligatorio del rechazo' : 'Observación'} /><button disabled={!puedeEditar} class="button secondary small" onclick={() => guardarVeredicto(item, link)}>Guardar veredicto</button></div>{/each}</div>
					</article>
				{/each}</div></details>
			{:else}<p class="empty">No hay evidencias que coincidan con los filtros.</p>{/each}</section>
			<section class="panel audit-panel"><div class="panel-heading"><div><h3>Auditoría reciente</h3><p>Actividad de perfiles, evidencias, indicadores, asignaciones y cronograma.</p></div></div>{#each auditoria.slice(0, 30) as record (record.id)}<div class="audit-row"><span class="audit-icon"><History size={14} /></span><div><strong>{record.accion.replaceAll('_', ' ')}</strong><small>{record.entidad.replaceAll('_', ' ')} · {record.actor_nombre || 'Usuario'}</small></div><time>{fechaHumana(record.created_at)}</time></div>{:else}<p class="empty">Aún no hay acciones registradas.</p>{/each}</section>
		{:else if tab === 'indicadores'}
			<section class="view-heading"><div><div class="eyebrow">REGISTRO Y MONITOREO</div><h2>Indicadores</h2><p>Registra numerador, denominador, meta y evidencias por periodo mensual.</p></div><div class="button-row"><button class="button secondary" onclick={exportarIndicadores}><Download size={14} /> Exportar CSV</button><label class="select-inline">Periodo<select bind:value={mes} onchange={cambiarMes}>{#each periodos as name, i}<option value={i + 1}>{name}</option>{/each}</select></label></div></section>
			<section class="panel filters"><label class="search"><Search size={16} /><input bind:value={qIndicador} placeholder="Buscar código, programa o indicador" /></label><label>Programa<select bind:value={programaIndicador}><option value="">Todos</option>{#each [...new Set(indicadores.map((item) => item.programa))] as programa}<option value={programa}>{programa}</option>{/each}</select></label><label>Frecuencia<select bind:value={frecuenciaIndicador}><option value="">Todas</option>{#each [...new Set(indicadores.map((item) => item.frecuencia || item.periodicidad).filter(Boolean))] as frequency}<option value={frequency}>{frequency}</option>{/each}</select></label></section>
			<section class="indicator-list">{#each indicadoresFiltrados as item (item.codigo)}{@const draft = draftIndicadores[item.codigo]}{@const actual = item.valores?.find((value: any) => value.mes === mes)}<details class="panel indicator-card"><summary class="indicator-summary"><span class="tag">{item.codigo}</span><span class="indicator-summary-title"><strong>{item.nombre}</strong><small>{item.programa} · {item.frecuencia || item.periodicidad || 'Frecuencia sin definir'}</small></span><span class="indicator-result">{actual?.estado === 'NO_APLICA' ? 'No aplica' : actual?.resultado ?? 'Sin dato'}</span><span class="state state-pendiente">Meta {item.meta ?? 'sin definir'} {item.unidad ?? ''}</span><ChevronRight size={15} /></summary><div class="indicator-detail"><details class="indicator-history"><summary>Historial mensual del año</summary><div class="month-history">{#each item.valores ?? [] as value (value.id)}<span>{mesNombre(value.mes)} · {value.estado === 'NO_APLICA' ? 'No aplica' : `${value.numerador ?? '—'} / ${value.denominador ?? '—'}`} · {value.resultado ?? 'sin resultado'}</span>{:else}<small>No hay valores registrados.</small>{/each}</div></details><div class="form-grid compact-grid"><label>Numerador<input disabled={!puedeEditar} type="number" step="any" bind:value={draft.numerador} /></label><label>Denominador<input disabled={!puedeEditar} type="number" step="any" bind:value={draft.denominador} /></label><label>Estado<select disabled={!puedeEditar} bind:value={draft.estado}><option value="REGISTRADO">Registrado</option><option value="NO_APLICA">No aplica</option><option value="PENDIENTE">Pendiente</option></select></label><label>Observación<input disabled={!puedeEditar} bind:value={draft.observacion} /></label><fieldset class="wide evidence-fieldset"><legend>Evidencias relacionadas · {draft.evidencia_ids.length} seleccionadas</legend><div class="evidence-checklist">{#each evidencias as evidence (evidence.id)}<label><input disabled={!puedeEditar} type="checkbox" checked={draft.evidencia_ids.includes(evidence.id)} onchange={() => toggleIndicadorEvidencia(item.codigo, evidence.id)} /><span><strong>{evidence.actividad}</strong><button class="text-link" onclick={() => evidenciaAbierta = evidence.id}>Ver evidencia</button><small>{fechaHumana(evidence.fecha_ejecucion ?? evidence.created_at)} · {evidence.estado || 'CARGADA'}</small></span></label>{:else}<small>No hay evidencias cargadas para esta vigencia.</small>{/each}</div></fieldset><button disabled={!puedeEditar} class="button primary" onclick={() => guardarIndicador(item)}>Guardar {mesNombre(mes)}</button></div></div></details>{:else}<p class="empty">No hay indicadores para esos filtros.</p>{/each}</section>
		{:else if tab === 'encuestas'}
			<section class="view"><div class="view-heading"><div><div class="eyebrow">PERCEPCIÓN Y PARTICIPACIÓN · {vigencia}</div><h2>Encuestas</h2><p>Diseña, publica y analiza encuestas de seguridad, salud, ambiente y PESV desde el módulo especializado.</p></div><a class="button primary" href="/dashboard/encuestas">Abrir módulo de encuestas <ArrowUpRight size={15} /></a></div><div class="panel survey-bridge"><div class="survey-bridge-icon"><ClipboardList size={24} /></div><div><h3>Un solo lugar para crear y revisar encuestas</h3><p>El módulo actual conserva su editor, publicación, recepción de respuestas y resultados en tiempo real, sin duplicar herramientas dentro del Centro de evidencias.</p></div><a class="button secondary" href="/dashboard/encuestas">Ver encuestas</a></div></section>
		{:else if tab === 'divulgaciones'}
			<section class="view"><div class="view-heading"><div><div class="eyebrow">CONTENIDO PARA CONDUCTORES · {vigencia}</div><h2>Divulgaciones</h2><p>Publica información, imágenes y documentos para que las personas asignadas los consulten desde la app móvil.</p></div><span class="state state-ejecutada">{divulgaciones.filter((item) => item.estado === 'PUBLICADA').length} publicadas</span></div>
				<section class="panel"><div class="panel-heading"><div><h3>Nueva divulgación</h3><p>Guarda un borrador y publícalo cuando el texto y los adjuntos estén listos.</p></div></div><div class="form-grid"><label>Título<input disabled={!puedeEditar || divulgacionGuardando} bind:value={formDivulgacion.titulo} maxlength="180" placeholder="Ej. Recomendaciones para desplazamientos seguros" /></label><label>Resumen<input disabled={!puedeEditar || divulgacionGuardando} bind:value={formDivulgacion.resumen} maxlength="500" placeholder="Texto breve que aparecerá en el aviso" /></label><label class="wide">Contenido<textarea disabled={!puedeEditar || divulgacionGuardando} bind:value={formDivulgacion.contenido} rows="5" placeholder="Escribe la información que podrán consultar los conductores. Puedes acompañarla con imágenes o archivos."></textarea></label><div class="wide disclosure-target"><strong>Destinatarios</strong><label class="check-line"><input disabled={!puedeEditar || divulgacionGuardando} type="checkbox" checked={divulgacionTodos} onchange={(event) => { divulgacionTodos = (event.currentTarget as HTMLInputElement).checked; if (divulgacionTodos) divulgacionIds = []; }} /><span>Todos los conductores activos</span></label>{#if !divulgacionTodos}<label class="search"><Search size={15} /><input disabled={!puedeEditar || divulgacionGuardando} bind:value={divulgacionSearch} placeholder="Buscar conductor por nombre o sede" /></label><div class="disclosure-recipients">{#each responsables.conductores.filter((person) => `${person.nombre} ${person.apellido ?? ''} ${person.sede_trabajo ?? ''}`.toLocaleLowerCase('es').includes(divulgacionSearch.toLocaleLowerCase('es'))).slice(0, 250) as person (person.id)}<label class="check-line"><input disabled={!puedeEditar || divulgacionGuardando} type="checkbox" checked={divulgacionIds.includes(person.id)} onchange={() => toggleDestinatarioDivulgacion(person.id)} /><span>{person.nombre} {person.apellido ?? ''}<small>{person.sede_trabajo || 'Sin sede'}</small></span></label>{:else}<small>No hay conductores que coincidan.</small>{/each}</div><small>{divulgacionIds.length} conductores seleccionados</small>{/if}</div><label class="wide upload-drop"><FileUp size={17} /> Imágenes y archivos<input bind:this={inputDivulgacion} disabled={!puedeEditar || divulgacionGuardando} type="file" multiple onchange={(event) => divulgacionFiles = Array.from((event.currentTarget as HTMLInputElement).files ?? [])} /><small>Se conservará el formato original. Máximo 50 MB por archivo.</small>{#if divulgacionFiles.length}<span class="selected-files">{divulgacionFiles.map((file) => `${file.name} · ${bytesHumano(file.size)}`).join(' · ')}</span>{/if}</label><div class="form-actions wide"><button disabled={!puedeEditar || divulgacionGuardando} class="button primary" onclick={crearDivulgacion}><FileUp size={15} /> {divulgacionGuardando ? 'Guardando…' : 'Guardar borrador'}</button></div></div></section>
				<div class="disclosure-list">{#each divulgaciones as item (item.id)}<details class="panel disclosure-card"><summary><span><strong>{item.titulo}</strong><small>{item.resumen || 'Sin resumen'} · {item.total_leidos ?? 0}/{item.total_destinatarios ?? item.destinatarios?.length ?? 0} leyeron</small></span><span class="state state-{item.estado.toLowerCase()}">{item.estado}</span><ChevronRight size={16} /></summary><div class="disclosure-content">{#if item.contenido}<p>{item.contenido}</p>{/if}<div class="disclosure-files">{#each item.archivos ?? [] as file (file.id)}<div><FileClock size={15} /><strong>{file.nombre_archivo}</strong><small>{bytesHumano(file.tamano_bytes)}</small><button class="text-link" onclick={() => hseqApi.descargarArchivoDivulgacion(item.id, file.id)}>Abrir / descargar</button></div>{:else}<small>Esta divulgación no tiene adjuntos.</small>{/each}</div><details class="disclosure-audience"><summary>Destinatarios · {item.destinatarios?.length ?? 0}</summary><div>{#each item.destinatarios ?? [] as recipient (recipient.id)}<span class:read={Boolean(recipient.leido_at)}>{recipient.destinatario_nombre || recipient.nombre || 'Conductor'}{recipient.sede_nombre ? ` · ${recipient.sede_nombre}` : ''}<small>{recipient.leido_at ? `Leída ${fechaHumana(recipient.leido_at)}` : 'Sin leer'}</small></span>{/each}</div></details><footer class="disclosure-actions">{#if item.estado === 'BORRADOR'}<button disabled={!puedeEditar} class="button primary small" onclick={() => publicarDivulgacion(item)}><FileUp size={14} /> Publicar y notificar</button>{:else if item.estado === 'PUBLICADA'}<button disabled={!puedeEditar} class="button secondary small" onclick={() => cerrarDivulgacion(item)}>Cerrar divulgación</button>{/if}</footer></div></details>{:else}<p class="empty">Todavía no hay divulgaciones para {vigencia}.</p>{/each}</div>
			</section>
		{:else}
			<section class="view-heading"><div><div class="eyebrow">REQUISITOS Y MARCO LEGAL</div><h2>Análisis de normas aplicables</h2><p>Relaciona los requisitos con las normas y deja una justificación de aplicabilidad.</p></div><button class="button secondary" onclick={copiarPrompt}>Copiar instrucción para análisis <ClipboardCheck size={15} /></button></section>
			<div class="norm-workspace">
			<section class="panel analysis-panel"><div class="panel-heading"><div><h3>Aplicabilidad de requisitos según la empresa</h3><p>La decisión queda vinculada al requisito y la vigencia.</p></div><span class="tag">{analisis.length} analizados</span></div>{#each requisitos as req (req.id)}{@const draft = analysisDrafts[req.id] ?? { aplicabilidad: 'PENDIENTE', justificacion: '', observacion: '', normas: [] }}<article class="analysis-row"><div class="analysis-title"><span class="element-number">{req.elemento || '—'}</span><div><strong>{req.codigo} · {req.numeral} · {req.nombre}</strong><small>{req.descripcion}</small></div></div><div class="analysis-fields"><select disabled={!puedeEditar} bind:value={draft.aplicabilidad}><option value="PENDIENTE">Pendiente</option><option value="APLICA">Aplica</option><option value="NO_APLICA">No aplica</option><option value="EN_REVISION">En revisión</option></select><select multiple size="3" onchange={(event) => draft.normas = Array.from((event.currentTarget as HTMLSelectElement).selectedOptions, (option) => option.value)}>{#each normas as standard}<option value={standard.codigo} selected={draft.normas.includes(standard.codigo)}>{standard.nombre}</option>{/each}</select><input disabled={!puedeEditar} bind:value={draft.justificacion} placeholder="Justificación de aplicabilidad" /><button disabled={!puedeEditar} class="button secondary small" onclick={() => guardarAnalisis(req.id)}>Guardar</button></div></article>{/each}</section>
			<div class="norm-analysis-stack">
			<section class="panel"><div class="panel-heading"><div><h3>Analizar una norma nueva</h3><p>Registra la referencia, su entidad y el articulado relevante.</p></div></div><div class="form-grid"><label>Código<input disabled={!puedeEditar} bind:value={formNorma.codigo} placeholder="Se genera si queda vacío" /></label><label>Norma<input disabled={!puedeEditar} bind:value={formNorma.nombre} /></label><label>Entidad que la expide<input disabled={!puedeEditar} bind:value={formNorma.entidad_emisora} /></label><label>Tipo<input disabled={!puedeEditar} bind:value={formNorma.tipo} /></label><label>Fecha de expedición<input disabled={!puedeEditar} type="date" bind:value={formNorma.fecha_expedicion} /></label><label class="wide">Descripción<textarea disabled={!puedeEditar} rows="2" bind:value={formNorma.descripcion}></textarea></label><label class="wide">Texto de la norma<textarea disabled={!puedeEditar} rows="5" bind:value={formNorma.texto} placeholder="Pega el articulado, ámbito de aplicación y derogatorias."></textarea></label><button disabled={!puedeEditar} class="button primary" onclick={crearNorma}>Guardar norma</button></div></section>
			<section class="panel"><div class="panel-heading"><div><h3>Resultado del análisis</h3><p>Puedes pegar el JSON generado por un análisis externo y aplicarlo al catálogo.</p></div></div><textarea class="analysis-paste" rows="7" bind:value={analysisPaste} placeholder="Pega aquí la lista de resultados en formato JSON."></textarea><div class="actions"><button class="button secondary" onclick={copiarPrompt}>Copiar instrucción</button><button disabled={!puedeEditar} class="button primary" onclick={importarAnalisis}>Importar análisis</button></div></section>
			</div></div>
			<section class="panel"><div class="panel-heading"><div><h3>Normas del catálogo base</h3><p>Referencias de los requisitos estáticos.</p></div></div><div class="norm-cards">{#each normas as standard (standard.codigo)}<article><strong>{standard.nombre}</strong><small>{standard.entidad_emisora} · {standard.tipo}</small><p>{standard.descripcion || 'Referencia normativa del catálogo de requisitos.'}</p></article>{/each}</div></section>
		{/if}
	{/if}
</div>

{#if evidenciaAbierta}<HseqEntrega evidenciaId={evidenciaAbierta} archivoInicialId={archivoGaleriaId} {puedeEditar} cerrar={() => evidenciaAbierta = ''} actualizado={() => cargar()} />{/if}

<style>
 .pesv-access-toolbar { display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:.75rem 0;font-size:.95rem; }.access-chip { display:inline-flex;align-items:center;min-height:1.8rem;padding:.28rem .72rem;border:1px solid var(--brand-line);border-radius:999px;background:var(--brand-soft);color:var(--brand);font-size:.75rem;font-weight:750;line-height:1; }.access-chip.read-only { border-color:var(--line);background:var(--wash);color:var(--muted); }
 button:disabled,input:disabled,textarea:disabled,select:disabled{opacity:.65;cursor:not-allowed}

	.evidence-center { --ink:var(--text-primary); --muted:var(--text-muted); --line:var(--border-default); --paper:var(--bg-surface); --wash:var(--bg-base); --brand:#166534; --brand-soft:#f0fdf4; --brand-line:#bbf7d0; --amber:#9a5b12; --danger:#a23434; color:var(--ink); font-family:var(--font-sans); line-height:1.5; padding:1.5rem; }
	.topbar { display:flex; align-items:flex-end; justify-content:space-between; gap:1rem 1.5rem; padding:1.25rem 1.5rem; }
	.heading { flex:1; min-width:0; }.eyebrow { margin:0 0 .25rem; color:var(--brand); font-size:.72rem; font-weight:700; letter-spacing:.08em; text-transform:uppercase; }.heading h1 { color:var(--text-primary); font-family:var(--font-display); font-size:1.7rem; font-weight:800; line-height:1.15; margin:0; letter-spacing:-.025em; }.heading p { color:var(--text-muted); margin:.35rem 0 0; font-size:.85rem; }
	.global-controls { display:flex; align-items:end; gap:.65rem; }.global-controls label,.select-inline { display:grid; gap:.35rem; font-size:.72rem; color:var(--text-muted); font-weight:700; }.global-controls input,.global-controls select { width:8rem; border:1px solid var(--border-default); border-radius:12px; color:var(--text-primary); background:var(--bg-surface); font:inherit; font-size:.82rem; padding:.55rem .7rem; }.global-controls select { width:11rem; }
	.evidence-center :is(h2, h3) { font-family:var(--font-display); }
	.tabs { display:flex; flex-wrap:wrap; align-self:flex-start; gap:.3rem; margin:.8rem 0 1rem; padding:.3rem; border:1.5px solid var(--border-default); border-radius:16px; background:var(--bg-surface); }.tabs button { display:flex; gap:.45rem; align-items:center; white-space:nowrap; border:0; border-radius:12px; background:transparent; padding:.45rem .9rem; color:var(--text-muted); font-family:var(--font-sans); font-size:.82rem; font-weight:700; cursor:pointer; transition:background .15s ease, color .15s ease; }.tabs button:hover { color:var(--text-primary); background:var(--bg-base); }.tabs button.active { color:#fff; background:var(--brand); }
	.view-heading { display:flex; align-items:end; justify-content:space-between; gap:1rem; margin:1.1rem 0 .9rem; }.view-heading h2 { margin:0; color:var(--text-primary); font-family:var(--font-display); font-size:1.35rem; font-weight:800; letter-spacing:-.025em; }.view-heading p { margin:.35rem 0 0; color:var(--muted); font-size:.85rem; }.view-heading>label { display:flex; align-items:center; gap:.45rem; color:var(--muted); font-size:.78rem; }
	.panel { border:1px solid var(--border-subtle); border-radius:20px; background:var(--paper); padding:1.1rem 1.25rem; margin-bottom:.9rem; box-shadow:var(--shadow-card); }.panel-heading { display:flex; align-items:flex-start; justify-content:space-between; gap:.75rem; margin-bottom:.9rem; }.panel-heading h3 { color:var(--text-primary); font-family:var(--font-display); font-size:.98rem; font-weight:800; margin:0; }.panel-heading p { margin:.25rem 0 0; color:var(--muted); font-size:.8rem; }.panel-heading .eyebrow { margin-bottom:.25rem; }
	.form-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(14rem,1fr)); gap:.8rem; align-items:end; }.form-grid label,.panel label { display:grid; gap:.35rem; font-size:.78rem; font-weight:650; color:#405246; }.form-grid small,.panel label small { color:var(--muted); font-size:.7rem; font-weight:450; }.form-grid .wide { grid-column:1/-1; }.form-grid input,.form-grid select,.form-grid textarea,.panel input,.panel select,.panel textarea,.global-controls input,.global-controls select,.select-inline select,.view-heading select { min-width:0; width:100%; border:1px solid #cfdad1; border-radius:7px; background:#fff; color:var(--ink); padding:.54rem .62rem; font:inherit; font-size:.79rem; outline:none; }.form-grid input:focus,.form-grid select:focus,.form-grid textarea:focus,.panel input:focus,.panel select:focus,.panel textarea:focus { border-color:#4e9a69; box-shadow:0 0 0 3px #dcfce7; }.form-grid textarea,.panel textarea { resize:vertical; }.global-controls input,.global-controls select { padding:.45rem .55rem; }.site-form { margin-top:1rem; padding-top:.9rem; border-top:1px solid var(--line); }.site-form button { justify-self:start; }
	.requirement-picker,.expected-select { min-width:0; margin:0; padding:.75rem; border:1px solid var(--line); border-radius:10px; background:#f8fbf9; }.requirement-picker legend,.expected-select legend { padding:0 .25rem; color:#405246; font-size:.78rem; font-weight:700; }.requirement-picker>p,.expected-select>small { margin:.1rem 0 .55rem; color:var(--muted); font-size:.7rem; }.requirement-options,.expected-options { display:grid; grid-template-columns:repeat(auto-fit,minmax(16rem,1fr)); gap:.4rem; max-height:18rem; overflow:auto; }.requirement-option,.panel label.requirement-option { display:flex; align-items:flex-start; gap:.5rem; width:100%; padding:.55rem; border:1px solid var(--line); border-radius:8px; background:#fff; cursor:pointer; font-size:.75rem; }.requirement-option input[type=checkbox],.expected-options input[type=checkbox] { flex:none; width:auto; margin:.15rem 0 0; accent-color:#166534; }.requirement-option>span { display:grid; gap:.15rem; }.requirement-option strong { color:var(--ink); font-size:.74rem; }.requirement-option small { color:var(--muted); font-size:.67rem; font-weight:450; }.expected-options .check-line { display:flex; align-items:flex-start; gap:.45rem; color:#405246; font-size:.72rem; }
	.button,.icon-button { border:1px solid #cfdad1; border-radius:7px; background:#fff; color:var(--ink); display:inline-flex; align-items:center; justify-content:center; gap:.4rem; padding:.58rem .78rem; font:inherit; font-size:.78rem; font-weight:700; cursor:pointer; }.button:hover,.icon-button:hover { background:var(--wash); }.button.primary { color:white; border-color:var(--brand); background:var(--brand); }.button.primary:hover { background:#14532d; }.button.secondary { color:var(--brand); border-color:#b5d5bc; background:#fff; }.button.small { padding:.4rem .6rem; font-size:.72rem; }.button:disabled { opacity:.55; cursor:wait; }.icon-button { width:34px; height:34px; padding:0; font-size:1.25rem; }.actions { display:flex; align-items:center; gap:.75rem; margin:.8rem 0; }.actions-inline,.button-row { display:flex; align-items:center; gap:.5rem; }.text-link { border:0; background:transparent; color:var(--brand); display:inline-flex; align-items:center; gap:.2rem; font:inherit; font-size:.75rem; font-weight:700; cursor:pointer; }.quiet { color:var(--muted); font-size:.75rem; }
	.site-list { display:flex; flex-wrap:wrap; gap:.5rem; }.site-chip,.badge,.tag { display:inline-flex; align-items:center; gap:.35rem; border:1px solid var(--brand-line); border-radius:999px; background:var(--brand-soft); color:var(--brand); padding:.3rem .58rem; font-size:.7rem; font-weight:700; }.site-chip small { font-weight:500; }.badge { padding:.38rem .65rem; }.muted-badge,.tag.muted-tag { border-color:var(--line); color:var(--muted); background:var(--wash); }.empty { color:var(--muted); padding:1rem; text-align:center; font-size:.82rem; }.error-panel { border-color:#f0c9c9; color:var(--danger); }.loading { display:flex; justify-content:center; align-items:center; gap:.65rem; padding:3rem; color:var(--muted); }.spinner { width:18px; height:18px; border:2px solid var(--brand-line); border-top-color:var(--brand); border-radius:50%; animation:spin .8s linear infinite; }@keyframes spin { to { transform:rotate(360deg) } }
	.kpis { display:grid; grid-template-columns:repeat(auto-fit,minmax(12rem,1fr)); gap:.75rem; margin:.9rem 0; }.kpis article { padding:1rem; border:1px solid var(--line); border-radius:11px; background:linear-gradient(140deg,#fff,var(--wash)); }.kpis span,.kpis small { display:block; color:var(--muted); font-size:.75rem; }.kpis strong { display:block; margin:.25rem 0; color:var(--brand); font-size:1.75rem; letter-spacing:-.04em; }.dashboard-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(20rem,1fr)); gap:.8rem; }.element-list button { display:flex; align-items:center; gap:.7rem; width:100%; padding:.65rem 0; border:0; border-bottom:1px solid #edf1ed; background:transparent; text-align:left; cursor:pointer; }.element-number { width:2rem; height:2rem; display:grid; place-items:center; border-radius:7px; background:var(--brand-soft); color:var(--brand); font-weight:800; }.element-info { display:grid; gap:.16rem; flex:1; }.element-info small { color:var(--muted); }.meter { display:block; height:5px; border-radius:9px; background:#eaf0eb; overflow:hidden; margin-top:.18rem; }.meter i { display:block; height:100%; background:#4b9867; }.norm-summary>div { display:flex; align-items:center; justify-content:space-between; gap:1rem; padding:.55rem 0; border-bottom:1px solid #edf1ed; font-size:.8rem; }.norm-summary b { color:var(--brand); }.alert-row { display:flex; align-items:center; gap:.65rem; padding:.55rem 0; border-bottom:1px solid #edf1ed; }.alert-row>div { display:grid; gap:.15rem; }.dashboard-grid .alert-row>div { flex:1; min-width:0; }.alert-row strong { font-size:.78rem; }.alert-row small { color:var(--muted); font-size:.7rem; }.alert-dot { width:9px; height:9px; border-radius:50%; background:#db9c36; flex:none; }.alert-dot.danger { background:var(--danger); }.empty-dot { background:#b7c4b9; }
	.filters { display:flex; flex-wrap:wrap; gap:.7rem; align-items:end; }.filters>label { min-width:10rem; }.filters .search { display:flex; align-items:center; min-width:15rem; flex:1; border:1px solid #cfdad1; border-radius:7px; padding-left:.6rem; color:var(--muted); }.filters .search input { border:0; box-shadow:none; }.table-panel { padding:0; overflow:hidden; }.table-wrap { width:100%; overflow:auto; }table { width:100%; border-collapse:collapse; font-size:.76rem; }th { background:#f6f9f6; color:#627267; text-align:left; font-size:.67rem; letter-spacing:.06em; text-transform:uppercase; white-space:nowrap; }th,td { padding:.68rem .7rem; border-bottom:1px solid #e9eee9; vertical-align:top; }td strong,td b { display:block; }.table-wrap td small { display:block; color:var(--muted); margin-top:.18rem; max-width:34rem; }.expected-line { display:block; margin:.18rem 0; color:#485a4d; }.state { display:inline-flex; align-items:center; border-radius:999px; padding:.25rem .48rem; white-space:nowrap; background:#f0f2f0; color:#5c675f; font-size:.65rem; font-weight:800; }.state-aprobada,.state-cumple,.state-no_aplica { background:#eaf6ee; color:#27633a; }.state-cargada,.state-por_revisar,.state-pendiente { background:#fff6e5; color:#8c5c15; }.state-requiere_ajuste,.state-vencida { background:#fff0ed; color:#a23c30; }.tag.local-tag { margin-top:.3rem; width:max-content; }.filters select { max-width:15rem; }
	.icon-button.remove { color:var(--danger); }.assignment-card { padding:.8rem 0; border-top:1px solid var(--line); }.assignment-heading { display:flex; justify-content:space-between; gap:1rem; }.assignment-heading h3 { margin:.35rem 0 .15rem; font-size:.9rem; }.assignment-heading p { margin:0; color:var(--muted); font-size:.75rem; }.recipient-followup { display:grid; grid-template-columns:minmax(9rem,1fr) repeat(auto-fit,minmax(8rem,1fr)); gap:.45rem; align-items:center; border-top:1px solid #edf1ed; padding:.55rem 0; }.recipient-name { display:grid; gap:.15rem; font-size:.75rem; }.recipient-name small { color:var(--muted); }.followup-period { display:grid; gap:.25rem; font-size:.68rem; }.followup-period select { padding:.35rem; }.send-links { display:flex; gap:.5rem; }.send-links a { color:var(--brand); font-size:.7rem; }
	.activity-card { display:grid; grid-template-columns:3.2rem 1fr; gap:.8rem; padding:.85rem 0; border-top:1px solid var(--line); }.activity-date { height:3rem; display:grid; align-content:center; justify-items:center; border-radius:8px; background:var(--brand-soft); color:var(--brand); }.activity-date strong { font-size:1.1rem; }.activity-date small { font-size:.67rem; }.activity-title { display:flex; justify-content:space-between; gap:.7rem; align-items:start; }.activity-title h3 { margin:0; font-size:.9rem; }.activity-title p { margin:.22rem 0 .45rem; color:var(--muted); font-size:.75rem; }.compact-grid { grid-template-columns:repeat(auto-fit,minmax(10rem,1fr)); margin-top:.65rem; }.activity-body details { margin-top:.5rem; color:var(--muted); font-size:.75rem; }.activity-body details p { margin:.3rem; }.indicator-list { display:grid; grid-template-columns:repeat(auto-fit,minmax(23rem,1fr)); gap:.75rem; }.indicator-card h3 { margin:.55rem 0 .25rem; font-size:.92rem; }.indicator-card>p { margin:.2rem 0 .65rem; color:var(--muted); font-size:.75rem; }.indicator-top { display:flex; flex-wrap:wrap; gap:.4rem; }.indicator-card details { margin:.5rem 0; color:var(--muted); font-size:.73rem; }.month-history { display:grid; grid-template-columns:repeat(auto-fit,minmax(8rem,1fr)); gap:.3rem; padding-top:.5rem; }.month-history span { padding:.35rem; border-radius:5px; background:var(--wash); }.indicator-card .form-grid { margin-top:.65rem; }
	.evidence-record { border-top:1px solid var(--line); padding:.85rem 0; }.evidence-head { display:flex; justify-content:space-between; gap:1rem; }.evidence-head h3 { margin:.25rem 0; font-size:.9rem; }.evidence-head p,.evidence-record>p { margin:.2rem 0; color:var(--muted); font-size:.75rem; }.linked-items { display:grid; gap:.4rem; margin:.6rem 0; }.linked-items>div { display:grid; grid-template-columns:minmax(12rem,1.3fr) minmax(8rem,.7fr) minmax(10rem,1fr) auto; gap:.4rem; align-items:center; padding:.45rem; background:var(--wash); border-radius:7px; font-size:.72rem; }.files { display:flex; flex-wrap:wrap; gap:.4rem; }.file-link { display:inline-flex; align-items:center; gap:.3rem; border:1px solid var(--line); border-radius:6px; background:#fff; padding:.4rem .5rem; color:var(--brand); cursor:pointer; font:inherit; font-size:.7rem; }.file-link small { color:var(--muted); }.upload-zone { border:1px dashed #a7b9aa; border-radius:9px; padding:1rem; display:grid!important; justify-items:center; color:var(--brand)!important; background:#f8fcf8; }.upload-zone input[type=file] { width:100%; }.file-staged { width:100%; display:grid; grid-template-columns:1fr minmax(12rem,1fr); gap:.5rem; align-items:center; color:var(--muted); font-size:.72rem; }.file-staged input { background:white; }.audit-row { display:grid; grid-template-columns:2rem 1fr auto; gap:.5rem; align-items:center; border-top:1px solid #edf1ed; padding:.5rem 0; }.audit-icon { display:grid; place-items:center; width:1.7rem; height:1.7rem; border-radius:50%; color:var(--brand); background:var(--brand-soft); }.audit-row div { display:grid; gap:.15rem; font-size:.75rem; }.audit-row small,.audit-row time { color:var(--muted); font-size:.68rem; }.analysis-row { padding:.7rem 0; border-top:1px solid var(--line); }.analysis-title { display:flex; align-items:start; gap:.55rem; }.analysis-title div { display:grid; gap:.2rem; }.analysis-title strong { font-size:.77rem; }.analysis-title small { max-width:65rem; color:var(--muted); font-size:.7rem; }.analysis-fields { display:grid; grid-template-columns:minmax(8rem,.5fr) minmax(12rem,1fr) minmax(12rem,1fr) auto; gap:.45rem; margin:.55rem 0 0 2.55rem; align-items:start; }.analysis-paste { width:100%; border:1px solid #cfdad1; border-radius:7px; padding:.6rem; font:inherit; font-size:.78rem; }.norm-cards { display:grid; grid-template-columns:repeat(auto-fit,minmax(15rem,1fr)); gap:.55rem; }.norm-cards article { border:1px solid var(--line); border-radius:8px; padding:.65rem; display:grid; gap:.25rem; }.norm-cards strong { font-size:.78rem; }.norm-cards small,.norm-cards p { color:var(--muted); font-size:.7rem; margin:0; }
	@media(max-width:820px) { .evidence-center { padding:1rem 1rem 2rem; }.topbar { align-items:flex-start; flex-wrap:wrap; padding:1.25rem; }.global-controls { width:100%; margin-left:0; }.tabs { flex-wrap:nowrap; max-width:100%; overflow-x:auto; }.view-heading { align-items:flex-start; flex-direction:column; }.recipient-followup { grid-template-columns:1fr 1fr; }.linked-items>div,.analysis-fields { grid-template-columns:1fr; margin-left:0; }.actions-inline,.button-row { flex-wrap:wrap; }.site-form button { width:100%; }.activity-card { grid-template-columns:2.5rem 1fr; } }
	.workspace-head { margin-bottom:.25rem; padding:1rem 1.15rem 0; overflow:hidden; border-radius:16px; background:#166534; }.workspace-head .topbar { padding:1rem .3rem .9rem; border:0; border-radius:0; background:transparent; box-shadow:none; }.workspace-head .heading .eyebrow { color:rgba(255,255,255,.74); }.workspace-head .heading h1,.workspace-head .heading p { color:#fff; }.workspace-head .heading p { opacity:.78; }.workspace-head .global-controls label { color:rgba(255,255,255,.78); }.workspace-head .global-controls input,.workspace-head .global-controls select { border-color:rgba(255,255,255,.3); color:#fff; background:rgba(255,255,255,.1); }.workspace-head .global-controls option { color:var(--ink); background:#fff; }.workspace-head .tabs { gap:.2rem; margin:0; padding:.55rem 0 0; border:0; border-top:1px solid rgba(255,255,255,.2); border-radius:0; background:transparent; }.workspace-head .tabs button { padding:.62rem .78rem; border-radius:9px 9px 0 0; color:rgba(255,255,255,.76); font-size:.74rem; }.workspace-head .tabs button:hover { color:#fff; background:rgba(255,255,255,.12); }.workspace-head .tabs button.active { color:#166534; background:var(--paper); }
	.catalog-list { display:grid; overflow:hidden; border:1px solid var(--line); border-radius:14px; background:var(--paper); }.requirement-row { display:block; padding:0; border:0; border-top:1px solid var(--line); }.requirement-row:first-child { border-top:0; }.requirement-row > summary { list-style:none; }.requirement-row > summary::-webkit-details-marker { display:none; }.req-summary { display:grid; grid-template-columns:100px minmax(0,1fr) auto; align-items:center; gap:.9rem; padding:.85rem 1rem; cursor:pointer; }.req-code { display:grid; gap:.18rem; color:var(--muted); font-size:.65rem; }.req-code strong { color:var(--brand); }.req-code small { font-size:.6rem; }.req-summary-main { display:grid; gap:.55rem; min-width:0; }.req-summary .req-heading { display:flex; align-items:center; justify-content:space-between; gap:.55rem; }.req-heading > span:first-child { display:grid; gap:.2rem; min-width:0; }.req-heading b { font-size:.8rem; }.req-heading small { color:var(--muted); font-size:.65rem; }.req-meter { display:grid; grid-template-columns:minmax(6rem,1fr) auto; gap:.55rem; align-items:center; }.req-meter .meter { margin:0; }.req-meter small { color:var(--muted); font-size:.61rem; }.req-body { padding:.8rem 1rem 1rem 7rem; border-top:1px solid var(--line); }.req-meta { display:flex; flex-wrap:wrap; gap:.45rem 1rem; color:var(--muted); font-size:.68rem; }.req-meta b { color:var(--ink); }.expected-list { display:grid; margin:.65rem 0; border-top:1px solid var(--line); }.expected-row { display:flex; justify-content:space-between; align-items:center; gap:.8rem; padding:.5rem 0; border-bottom:1px solid var(--line); }.expected-row > span { display:flex; align-items:center; gap:.45rem; color:var(--muted); font-size:.7rem; }.expected-row > span.covered { color:var(--brand); }.expected-row small { display:block; color:var(--muted); font-size:.62rem; }.req-actions { display:flex; flex-wrap:wrap; gap:.4rem; padding-top:.25rem; }
	.indicator-list { display:grid; grid-template-columns:1fr; gap:.5rem; }.indicator-card { padding:0; overflow:hidden; }.indicator-card > summary { list-style:none; }.indicator-card > summary::-webkit-details-marker { display:none; }.indicator-summary { display:grid; grid-template-columns:auto minmax(0,1fr) minmax(100px,.4fr) auto auto; align-items:center; gap:.7rem; padding:.8rem 1rem; cursor:pointer; }.indicator-summary-title { display:grid; gap:.15rem; min-width:0; }.indicator-summary-title strong { overflow:hidden; font-size:.8rem; text-overflow:ellipsis; white-space:nowrap; }.indicator-summary-title small { color:var(--muted); font-size:.66rem; }.indicator-result { color:var(--ink); font-size:.72rem; font-weight:750; }.indicator-card[open] .indicator-summary { border-bottom:1px solid var(--line); }.indicator-detail { padding:.7rem 1rem 1rem; }.indicator-history { margin-bottom:.65rem; color:var(--muted); font-size:.73rem; }.indicator-history > summary { cursor:pointer; font-weight:700; }.indicator-detail .form-grid { margin-top:.55rem; }
	.schedule-controls .panel-heading { align-items:center; }.month-chart .panel-heading { margin-bottom:.6rem; }.month-bars { display:grid; grid-template-columns:repeat(6,minmax(0,1fr)); gap:.45rem 1rem; }.month-bar { display:grid; grid-template-columns:2.2rem minmax(0,1fr) 2.6rem; align-items:center; gap:.4rem; }.month-bar > span:first-child,.month-bar small { color:var(--muted); font-size:.65rem; }.month-bar small { text-align:right; }.month-track { height:7px; overflow:hidden; border-radius:99px; background:var(--wash); }.month-track i { display:block; height:100%; border-radius:inherit; background:var(--brand); }.chart-legend { margin-top:.6rem; color:var(--muted); font-size:.65rem; }.chart-legend i { display:inline-block; width:8px; height:8px; margin-right:.25rem; border-radius:50%; background:var(--brand); }.schedule-table-head,.schedule-row > summary { display:grid; grid-template-columns:minmax(105px,.65fr) minmax(180px,1.5fr) minmax(150px,1fr) minmax(110px,.7fr) 20px; align-items:center; gap:.8rem; }.schedule-table-head { padding:.65rem .9rem; color:var(--muted); background:var(--wash); font-size:.63rem; font-weight:750; text-transform:uppercase; letter-spacing:.05em; }.schedule-row { border-top:1px solid var(--line); }.schedule-row > summary { list-style:none; padding:.7rem .9rem; cursor:pointer; }.schedule-row > summary::-webkit-details-marker { display:none; }.schedule-name,.schedule-owner { display:grid; gap:.15rem; min-width:0; }.schedule-name strong { overflow:hidden; font-size:.74rem; text-overflow:ellipsis; white-space:nowrap; }.schedule-name small,.schedule-owner small { overflow:hidden; color:var(--muted); font-size:.64rem; text-overflow:ellipsis; white-space:nowrap; }.schedule-owner { font-size:.69rem; }.schedule-date { font-size:.69rem; }.schedule-detail { padding:.7rem 1rem .9rem 9rem; border-top:1px solid var(--line); }.activity-history { margin-top:.6rem; color:var(--muted); font-size:.72rem; }.activity-history > summary { cursor:pointer; }
	@media(max-width:820px) { .workspace-head { padding:.85rem .8rem 0; }.workspace-head .topbar { padding:.7rem .15rem; }.req-summary { grid-template-columns:1fr auto; gap:.55rem; }.req-code { grid-column:1/-1; display:flex; align-items:center; gap:.5rem; }.req-summary-main { grid-column:1; }.req-body { padding:.75rem; }.month-bars { grid-template-columns:repeat(2,minmax(0,1fr)); }.schedule-table-head { display:none; }.schedule-row > summary { grid-template-columns:1fr auto; gap:.4rem .65rem; }.schedule-date,.schedule-name,.schedule-owner { grid-column:1; }.schedule-row > summary > .state { grid-column:2; grid-row:1/4; }.schedule-row > summary > svg { grid-column:2; grid-row:4; justify-self:end; }.schedule-detail { padding:.7rem; }.indicator-summary { grid-template-columns:auto minmax(0,1fr) auto; }.indicator-result { grid-column:2; }.indicator-summary > .state { grid-column:2; justify-self:start; }.indicator-summary > svg { grid-column:3; grid-row:1; } }
	.profile-layout { display:grid; grid-template-columns:minmax(0,1.55fr) minmax(260px,.72fr); gap:.8rem; align-items:start; }.profile-sections { display:grid; gap:.1rem; min-width:0; }.scope-sidebar { position:sticky; top:1rem; }.scope-sidebar .site-form { grid-template-columns:1fr; }.assignment-create-grid { display:grid; grid-template-columns:minmax(0,1.6fr) minmax(250px,.7fr); align-items:start; gap:.8rem; }.assignment-create-grid.assignment-editing { grid-template-columns:minmax(0,1fr); }.assignment-create-grid > .panel,.assignment-create-grid > section { min-width:0; }.assignment-preview { position:sticky; top:1rem; }.assignment-preview dl { display:grid; gap:.15rem; margin:0; }.assignment-preview dt { margin-top:.45rem; color:var(--muted); font-size:.65rem; font-weight:750; text-transform:uppercase; letter-spacing:.04em; }.assignment-preview dd { margin:0; font-size:.73rem; font-weight:700; }.assignment-preview dd small { display:block; margin-top:.12rem; color:var(--muted); font-size:.66rem; font-weight:450; }.preview-note { margin-top:.7rem; padding:.65rem; border-radius:8px; background:var(--wash); color:var(--muted); font-size:.68rem; }.norm-workspace { display:grid; grid-template-columns:minmax(0,1.15fr) minmax(300px,.85fr); gap:.8rem; align-items:start; }.norm-analysis-stack { display:grid; gap:0; }.step-heading { display:grid; grid-template-columns:2rem 1fr; align-items:center; gap:.12rem .55rem; padding:.55rem 0 .2rem; border-top:1px solid var(--line); }.step-heading > span { grid-row:span 2; display:grid; place-items:center; width:1.7rem; height:1.7rem; border-radius:50%; color:var(--brand); background:var(--brand-soft); font-size:.65rem; font-weight:800; }.step-heading strong { font-size:.75rem; }.step-heading small { color:var(--muted); font-size:.65rem; }
	@media(max-width:900px) { .profile-layout,.assignment-create-grid,.norm-workspace { grid-template-columns:1fr; }.scope-sidebar,.assignment-preview { position:static; }.scope-sidebar .site-form { grid-template-columns:repeat(auto-fit,minmax(12rem,1fr)); } }

	/* Mejora lectura y usa el ancho completo al desplegar un requisito. */
	.element-info b { font-size:.82rem; }
	.element-info small { font-size:.7rem; line-height:1.35; }
	.requirement-row .req-code { font-size:.74rem; }
	.requirement-row .req-code strong { font-size:.82rem; }
	.requirement-row .req-code small { font-size:.72rem; }
	.requirement-row .req-heading b { font-size:.9rem; line-height:1.35; }
	.requirement-row .req-heading small { font-size:.75rem; line-height:1.4; }
	.requirement-row .req-meter small { font-size:.72rem; }
	.requirement-row .req-summary > .state { font-size:.72rem; }
	.requirement-row .req-body { padding:.9rem 1rem 1rem; }
	.requirement-row .norm-tags span { font-size:.72rem; }
	.requirement-row .req-meta { font-size:.74rem; }
	.requirement-row .expected-row > span { font-size:.78rem; line-height:1.4; }
	.requirement-row .expected-row small { font-size:.74rem; }
	.indicator-summary-title { justify-self:stretch; text-align:left; }
	.indicator-summary-title strong { display:-webkit-box; overflow:hidden; color:var(--ink); font-size:.9rem; line-height:1.35; text-align:left; text-overflow:ellipsis; white-space:normal; -webkit-box-orient:vertical; -webkit-line-clamp:2; }
	.indicator-summary-title small { font-size:.75rem; line-height:1.4; text-align:left; }
	.indicator-result { font-size:.76rem; }
	.indicator-card > .indicator-summary { display:grid; justify-content:initial; grid-template-columns:90px minmax(0,1fr) minmax(90px,.36fr) auto auto; }
	@media(max-width:820px) { .requirement-row .req-body { padding:.8rem; }.requirement-row .req-meter { grid-template-columns:minmax(4rem,1fr) auto; gap:.4rem; }.indicator-card > .indicator-summary { grid-template-columns:auto minmax(0,1fr) auto; }.indicator-summary-title strong { font-size:.86rem; } }

	.evidence-fieldset { min-width:0; margin:0; padding:.55rem .65rem .65rem; border:1px solid var(--line); border-radius:9px; }
	.evidence-fieldset legend { padding:0 .25rem; color:#42544a; font-size:.68rem; font-weight:700; }
	.evidence-checklist { display:grid; gap:.3rem; max-height:230px; overflow:auto; }
	.evidence-checklist>label { display:flex; align-items:flex-start; gap:.5rem; padding:.42rem .5rem; border-radius:7px; background:#f7faf8; cursor:pointer; }
	.evidence-checklist input { width:auto; margin-top:.14rem; }
	.evidence-checklist span { display:grid; gap:.1rem; min-width:0; }
	.evidence-checklist strong { overflow:hidden; color:var(--ink); font-size:.69rem; text-overflow:ellipsis; }
	.evidence-checklist small { color:var(--muted); font-size:.62rem; }
	.recipient-options { display:grid; gap:.25rem; max-height:250px; overflow:auto; padding:.4rem; border:1px solid var(--line); border-radius:9px; background:#fff; }
	.recipient-options>label { display:flex; align-items:flex-start; gap:.5rem; padding:.38rem .45rem; border-radius:7px; background:#f7faf8; cursor:pointer; }
	.recipient-options input { width:auto; margin-top:.13rem; }
	.recipient-options span { display:grid; gap:.1rem; min-width:0; font-size:.7rem; }
	.recipient-options small { color:var(--muted); font-size:.62rem; }
	.recipient-selection { display:grid; gap:.35rem; }
	.recipient-selected-list { display:flex; flex-wrap:wrap; gap:.3rem; max-height:220px; overflow:auto; padding:.1rem; }
	.recipient-target { display:grid; gap:.45rem; min-width:0; }
	.recipient-target>label,.recipient-target>strong { font-size:.7rem; }

	/* La selección se lee como una lista: cada fila completa activa su checkbox y ahorra el alto de las tarjetas en columnas. */
	.assignment-requirement-picker .assignment-requirement-options { display:flex; flex-direction:column; gap:0; max-height:min(18rem,45vh); overflow:auto; padding:0; border:1px solid var(--line); border-radius:9px; background:#fff; }
	.assignment-requirement-picker label.assignment-requirement-option { display:grid; grid-template-columns:1rem minmax(0,1fr); align-items:center; gap:.65rem; min-height:2.55rem; padding:.42rem .65rem; border:0; border-bottom:1px solid var(--line); border-radius:0; background:transparent; }
	.assignment-requirement-picker label.assignment-requirement-option:last-of-type { border-bottom:0; }
	.assignment-requirement-picker label.assignment-requirement-option:hover { background:#f6faf7; }
	.assignment-requirement-picker label.assignment-requirement-option.is-selected { background:color-mix(in srgb,var(--brand) 8%,#fff); box-shadow:inset 3px 0 var(--brand); }
	.assignment-requirement-picker label.assignment-requirement-option:focus-within { outline:2px solid color-mix(in srgb,var(--brand) 55%,transparent); outline-offset:-2px; }
	.assignment-requirement-picker label.assignment-requirement-option input[type=checkbox] { width:1rem; height:1rem; margin:0; accent-color:var(--brand); }
	.assignment-requirement-picker label.assignment-requirement-option > span { display:flex; flex-wrap:wrap; align-items:baseline; gap:.12rem .7rem; min-width:0; }
	.assignment-requirement-picker label.assignment-requirement-option strong { flex:1 1 20rem; min-width:0; color:var(--ink); font-size:.78rem; line-height:1.35; }
	.assignment-requirement-picker label.assignment-requirement-option small { flex:0 0 auto; color:var(--muted); font-size:.72rem; line-height:1.35; }
	@media(max-width:640px) { .assignment-requirement-picker label.assignment-requirement-option { min-height:2.8rem; padding:.48rem .55rem; }.assignment-requirement-picker label.assignment-requirement-option strong { flex-basis:100%; }.assignment-requirement-picker label.assignment-requirement-option small { font-size:.7rem; } }

	.assignment-requirement-picker > .search { display:flex; flex-direction:row; align-items:center; gap:.45rem; width:100%; min-width:0; margin:.38rem 0 .5rem; padding:.1rem .65rem; border:1px solid var(--line); border-radius:9px; background:#fff; color:var(--muted); }
	.assignment-requirement-picker > .search:focus-within { border-color:var(--brand); box-shadow:0 0 0 3px color-mix(in srgb,var(--brand) 12%,transparent); }
	.assignment-requirement-picker > .search input { flex:1; width:100%; min-width:0; border:0; background:transparent; box-shadow:none; outline:none; }

	/* Asignaciones en lista con medios de contacto reconocibles. */
	.assignment-card { display:grid; gap:.3rem; padding:.7rem 0; border:0; border-top:1px solid var(--line); border-radius:0; background:transparent; box-shadow:none; }
	.assignment-summary { min-width:0; }
	.assignment-summary-title { display:flex; align-items:center; flex-wrap:wrap; gap:.35rem .55rem; }
	.assignment-summary-title h3 { min-width:0; margin:0; color:var(--ink); font-size:.82rem; line-height:1.35; }
	.assignment-summary > p { margin:.2rem 0 0; color:var(--muted); font-size:.69rem; line-height:1.4; }
	.assignment-recipient-list { display:grid; margin:.45rem 0 0; padding:0; list-style:none; }
	.recipient-followup { display:grid; grid-template-columns:minmax(12rem,.65fr) minmax(0,2fr); align-items:start; gap:.4rem .8rem; padding:.55rem .15rem; border-top:1px solid var(--line); }
	.recipient-name { display:flex; align-items:flex-start; gap:.45rem; min-width:0; color:var(--brand); }
	.recipient-name > span { display:grid; gap:.12rem; min-width:0; }
	.recipient-name strong { overflow-wrap:anywhere; color:var(--ink); font-size:.7rem; }
	.recipient-name small { color:var(--muted); font-size:.63rem; }
	.recipient-name .recipient-retired { color:var(--danger); font-weight:700; }
	.followup-list { display:flex; flex-wrap:wrap; align-items:start; gap:.3rem; min-width:0; }
	.followup-period { display:grid; flex:0 1 9rem; gap:.25rem; min-width:8rem; padding:.35rem .4rem; border:1px solid var(--line); border-radius:8px; color:var(--muted); background:var(--wash); font-size:.64rem; }
	.followup-period-heading { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:.2rem; }
	.followup-period-heading strong { color:var(--ink); font-size:.64rem; }
	.followup-period-controls { display:flex; align-items:center; gap:.2rem; }
	.followup-period select { flex:1; min-width:0; padding:.3rem .35rem; border:1px solid var(--line); border-radius:6px; color:var(--ink); background:var(--surface); font-size:.63rem; }
	.send-links { display:flex; flex-wrap:wrap; gap:.35rem; grid-column:2; }
	.channel-button { display:inline-flex; align-items:center; justify-content:center; gap:.4rem; min-height:2rem; padding:.35rem .62rem; border:1px solid transparent; border-radius:8px; font:inherit; font-size:.68rem; font-weight:750; text-decoration:none; cursor:pointer; transition:background-color .15s ease,border-color .15s ease,transform .15s ease; }
	.channel-button:hover { transform:translateY(-1px); }
	.channel-button:focus-visible { outline:2px solid currentColor; outline-offset:2px; }
	.channel-email { border-color:#bfdbfe; color:#1d4ed8!important; background:#eff6ff; }
	.channel-email:hover { border-color:#93c5fd; background:#dbeafe; }
	.channel-whatsapp { border-color:#b9edca; color:#128c4a!important; background:#effcf3; }
	.channel-whatsapp:hover { border-color:#86dfa3; background:#dcfce7; }
	.whatsapp-mark { width:1rem; height:1rem; flex:0 0 auto; fill:currentColor; }
	.assignment-card-actions { display:flex; flex-wrap:wrap; align-items:center; gap:.35rem; margin-top:.35rem; padding-top:.5rem; border-top:1px solid var(--line); }
	.assignment-card-actions .button { min-height:1.9rem; }
	@media(max-width:820px) { .recipient-followup { grid-template-columns:minmax(0,1fr); gap:.4rem; }.send-links { grid-column:1; }.followup-period { flex:1 1 8rem; } }


	.assignment-card > .assignment-summary { display:grid; grid-template-columns:minmax(0,1fr) auto; align-items:center; gap:.12rem .7rem; list-style:none; cursor:pointer; }
	.assignment-card > .assignment-summary::-webkit-details-marker { display:none; }
	.assignment-card > .assignment-summary > .assignment-summary-title,.assignment-card > .assignment-summary > p { grid-column:1; }
	.assignment-card > .assignment-summary > svg { grid-column:2; grid-row:1/4; color:var(--muted); transition:transform .18s ease; }
	.assignment-card[open] > .assignment-summary { padding-bottom:.5rem; border-bottom:1px solid var(--line); }
	.assignment-card[open] > .assignment-summary > svg { transform:rotate(90deg); }
	.assignment-summary-meta { grid-column:1; color:var(--muted); font-size:.66rem; }
	.history-groups { display:grid; gap:.6rem; }
	.history-activity { overflow:hidden; border:1px solid var(--line); border-radius:12px; background:var(--surface); }
	.history-activity > summary { display:grid; grid-template-columns:minmax(0,1fr) auto; align-items:center; gap:.75rem; padding:.85rem 1rem; list-style:none; cursor:pointer; }
	.history-activity > summary::-webkit-details-marker { display:none; }
	.history-group-title { display:grid; gap:.18rem; min-width:0; }
	.history-group-title strong { color:var(--ink); font-size:.88rem; }
	.history-group-title small { overflow:hidden; color:var(--muted); font-size:.7rem; text-overflow:ellipsis; }
	.history-group-state { display:flex; justify-content:flex-end; align-items:center; flex-wrap:wrap; gap:.35rem; }
	.history-submissions { padding:0 .9rem; border-top:1px solid var(--line); }
	.history-submission { display:grid; gap:.5rem; padding:.8rem .1rem; border-bottom:1px solid var(--line); }
	.history-submission:last-child { border-bottom:0; }
	.history-submission > header { display:flex; align-items:flex-start; justify-content:space-between; gap:.6rem; }
	.history-submission > header > div { display:grid; gap:.15rem; }
	.history-submission > header strong { color:var(--ink); font-size:.77rem; }
	.history-submission > header small,.history-submission > p { color:var(--muted); font-size:.7rem; }
	.history-submission > p { margin:0; }
	.history-requirements { display:flex; flex-wrap:wrap; gap:.3rem; }
	.history-requirements > span { padding:.25rem .45rem; border-radius:7px; background:var(--wash); color:var(--muted); font-size:.67rem; }
	.history-requirements b { color:var(--ink); }
	.history-files { display:grid; gap:.35rem; }
	.history-files-heading { display:flex; align-items:center; justify-content:space-between; gap:.5rem; font-size:.73rem; }
	.history-file-list { display:flex; flex-wrap:wrap; gap:.3rem; }
	.history-file-list button { display:flex; align-items:center; gap:.3rem; min-width:0; max-width:100%; padding:.3rem .45rem; border:1px solid var(--line); border-radius:7px; background:#fff; color:var(--ink); cursor:pointer; font:inherit; font-size:.67rem; }
	.history-file-list button span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
	.history-file-list button small { color:var(--muted); white-space:nowrap; }
	.history-link-reviews { display:grid; gap:.3rem; }
	.history-link-review { display:grid; grid-template-columns:minmax(10rem,1fr) auto minmax(8rem,.65fr) minmax(10rem,1fr) auto; align-items:center; gap:.35rem; padding:.4rem; border-radius:8px; background:var(--wash); font-size:.68rem; }
	.history-link-review input,.history-link-review select { min-width:0; padding:.35rem; border:1px solid var(--line); border-radius:6px; background:white; font:inherit; }
	.assignment-summary-meta strong { color:var(--brand); font-weight:800; }
	.recipient-progress { display:grid; gap:.2rem; margin-top:.25rem; color:var(--ink); font-size:.67rem; line-height:1.35; }
	.recipient-progress b { color:var(--brand); font-size:.78rem; }
	.progress-track { display:block; height:6px; overflow:hidden; border-radius:999px; background:#e8efeb; }
	.progress-track i { display:block; height:100%; border-radius:inherit; background:linear-gradient(90deg,#42a37a,var(--brand)); transition:width .2s ease; }
	.recipient-periods { min-width:0; }
	.recipient-periods > summary { display:inline-flex; align-items:center; min-height:2rem; padding:.35rem .6rem; border:1px solid var(--line); border-radius:8px; color:var(--brand); background:var(--surface); font-size:.68rem; font-weight:750; cursor:pointer; list-style:none; }
	.recipient-periods > summary::-webkit-details-marker { display:none; }
	.recipient-periods[open] > summary { margin-bottom:.35rem; background:var(--wash); }
	.recipient-periods .followup-list { max-height:20rem; overflow:auto; padding:.2rem; }
	.disclosure-target { display:grid; gap:.5rem; padding:.7rem; border:1px solid var(--line); border-radius:10px; background:var(--wash); }
	.disclosure-target > strong { color:var(--ink); font-size:.75rem; }
	.disclosure-recipients { display:grid; grid-template-columns:repeat(auto-fit,minmax(14rem,1fr)); gap:.25rem .6rem; max-height:14rem; overflow:auto; padding:.35rem; border:1px solid var(--line); border-radius:8px; background:var(--surface); }
	.disclosure-recipients .check-line { display:flex; align-items:flex-start; gap:.4rem; padding:.3rem; font-size:.69rem; }
	.disclosure-recipients .check-line span { display:grid; gap:.1rem; }.disclosure-recipients small,.disclosure-target>small { color:var(--muted); font-size:.64rem; }
	.disclosure-list { display:grid; gap:.5rem; }
	.disclosure-card { display:grid; gap:.55rem; padding:.8rem 1rem; }
	.disclosure-card > summary { display:grid; grid-template-columns:minmax(0,1fr) auto auto; align-items:center; gap:.7rem; cursor:pointer; list-style:none; }
	.disclosure-card > summary::-webkit-details-marker { display:none; }
	.disclosure-card > summary > span:first-child { display:grid; gap:.15rem; min-width:0; }
	.disclosure-card > summary strong { color:var(--ink); font-size:.82rem; }
	.disclosure-card > summary small { color:var(--muted); font-size:.68rem; }
	.disclosure-content { display:grid; gap:.6rem; padding-top:.55rem; border-top:1px solid var(--line); }
	.disclosure-content>p { margin:0; color:var(--ink); font-size:.76rem; line-height:1.5; white-space:pre-wrap; }
	.disclosure-files { display:grid; gap:.25rem; }
	.disclosure-files>div { display:flex; align-items:center; gap:.45rem; min-width:0; padding:.4rem 0; border-bottom:1px solid var(--line); color:var(--brand); }
	.disclosure-files strong { min-width:0; flex:1; overflow:hidden; color:var(--ink); font-size:.7rem; text-overflow:ellipsis; }
	.disclosure-files small { color:var(--muted); font-size:.64rem; white-space:nowrap; }
	.disclosure-audience { border:1px solid var(--line); border-radius:8px; }
	.disclosure-audience>summary { padding:.5rem .65rem; color:var(--brand); font-size:.69rem; font-weight:750; cursor:pointer; }
	.disclosure-audience>div { display:grid; grid-template-columns:repeat(auto-fit,minmax(13rem,1fr)); gap:.25rem; max-height:13rem; overflow:auto; padding:.5rem; border-top:1px solid var(--line); }
	.disclosure-audience>div>span { display:grid; padding:.3rem; border-radius:6px; background:var(--wash); color:var(--ink); font-size:.66rem; }
	.disclosure-audience>div>span.read { background:#eaf5ee; }
	.disclosure-audience small { color:var(--muted); font-size:.61rem; }
	.disclosure-actions { display:flex; justify-content:flex-end; gap:.4rem; }
	@media(max-width:760px) { .history-activity > summary { grid-template-columns:1fr; }.history-group-state { justify-content:flex-start; }.history-link-review { grid-template-columns:1fr; }.assignment-card > .assignment-summary { grid-template-columns:minmax(0,1fr) auto; } }


	.schedule-matrix-panel { display:grid; gap:.8rem; }.schedule-matrix-scroll { width:100%; overflow-x:auto; border:1px solid var(--line); border-radius:10px; }.schedule-matrix { width:100%; min-width:1180px; border-collapse:collapse; font-size:.72rem; }.schedule-matrix th,.schedule-matrix td { padding:.55rem .45rem; border-bottom:1px solid var(--line); text-align:center; vertical-align:middle; }.schedule-matrix thead th { position:sticky; top:0; z-index:1; background:var(--wash); color:var(--muted); font-size:.62rem; }.schedule-matrix th:first-child { position:sticky; left:0; z-index:2; width:260px; min-width:260px; background:var(--wash); text-align:left; }.schedule-matrix tbody th strong,.schedule-matrix tbody th small { display:block; }.schedule-matrix tbody th strong { color:var(--ink); font-size:.72rem; }.schedule-matrix tbody th small { margin-top:.15rem; color:var(--muted); font-size:.61rem; font-weight:500; }.schedule-matrix-cell { display:grid; justify-items:center; gap:.13rem; }.matrix-planned,.matrix-done { color:#89958d; font-size:.61rem; white-space:nowrap; }.matrix-planned b,.matrix-done b { font-size:.69rem; }.matrix-planned.has-value { color:#936118; }.matrix-done.has-value { color:var(--brand); }.matrix-total { border-left:1px solid var(--line); }.matrix-empty { padding:1.2rem!important; color:var(--muted); text-align:center!important; }.matrix-legend { display:flex; align-items:center; flex-wrap:wrap; gap:.9rem; }.matrix-legend span { display:inline-flex; align-items:center; }.matrix-legend .planned-key { background:#b17d25; }
	.survey-bridge { display:grid; grid-template-columns:auto 1fr auto; align-items:center; gap:1rem; }.survey-bridge h3 { margin:0; font-size:.92rem; }.survey-bridge p { margin:.25rem 0 0; color:var(--muted); font-size:.76rem; }.survey-bridge-icon { display:grid; place-items:center; width:2.8rem; height:2.8rem; border-radius:12px; background:var(--brand-soft); color:var(--brand); }
	@media(max-width:760px) { .survey-bridge { grid-template-columns:auto 1fr; }.survey-bridge>a { grid-column:2; justify-self:start; } }
	.inline-actions{display:inline-flex;align-items:center;gap:.45rem;flex-wrap:wrap}
	.expected-editor-preview{display:grid;gap:.35rem;margin:.55rem 0 0;padding:.55rem .7rem .55rem 2.4rem;border:1px solid var(--line);border-radius:9px;background:var(--wash);color:var(--ink);font-size:.8rem}
	.expected-editor-preview li{padding:.18rem .3rem;border-bottom:1px solid var(--line)}
	.assignment-evidence-selection{display:grid;gap:.6rem;margin-top:.75rem;padding:.7rem;border:1px solid var(--line);border-radius:9px;background:var(--wash)}
	.assignment-evidence-intro{display:grid;gap:.15rem}.assignment-evidence-intro small{color:var(--muted)}
	.assignment-evidence-group{display:grid;gap:.45rem;padding:.55rem;border:1px solid var(--line);border-radius:8px;background:#fff}
	.assignment-evidence-group-heading{display:flex;justify-content:space-between;gap:.4rem}
	.assignment-evidence-options{display:grid;grid-template-columns:repeat(auto-fill,minmax(15rem,1fr));gap:.35rem}
	.assignment-evidence-option{display:flex;align-items:center;gap:.5rem;padding:.5rem;border:1px solid var(--line);border-radius:7px;cursor:pointer}
	.assignment-evidence-option.is-selected{background:color-mix(in srgb,var(--brand) 8%,#fff);border-color:var(--brand)}
	.history-file-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(10rem,1fr));gap:.5rem}
	.history-file-list .history-file-tile{display:grid;grid-template-rows:5.5rem auto;gap:.4rem;min-width:0;padding:.4rem;text-align:left}
	.history-file-tile img{width:100%;height:5.5rem;object-fit:cover;border-radius:6px}
	.history-file-tile span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
	.history-file-tile small{display:block;color:var(--muted)}
	.history-add-file{position:relative;display:inline-flex;align-items:center;gap:.4rem;width:max-content;margin-top:.5rem;padding:.45rem .7rem;border:1px solid var(--brand);border-radius:8px;background:color-mix(in srgb,var(--brand) 8%,#fff);color:var(--brand);font-size:.75rem;font-weight:750;cursor:pointer}
	.history-add-file input{position:absolute;inset:0;width:100%;opacity:0;cursor:pointer}
</style>
