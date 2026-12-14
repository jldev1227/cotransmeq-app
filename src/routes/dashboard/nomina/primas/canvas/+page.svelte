<script lang="ts">
	import { confirmar, confirmarEliminacion } from '$lib/stores/confirm';
	import CargaMascota from '$lib/components/ui/CargaMascota.svelte';
	/**
	 * Canvas de PRIMAS de nómina.
	 *
	 * Era la segunda pestaña de `/dashboard/nomina`. A diferencia de Análisis,
	 * este SÍ escribe: crea, edita, borra, previsualiza envíos, los manda,
	 * alterna la visibilidad en el portal del conductor y consulta firmas.
	 *
	 * Por eso su `onSalir` pregunta antes de saltar a otro canvas: con un
	 * formulario abierto a medias, cambiar de canvas tira lo escrito sin aviso.
	 *
	 * No monta Univer. La cáscara (`UniverShell`, vía el `+layout@.svelte`) es
	 * solo layout de viewport completo más el toolbar con el «Ir a…».
	 */
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { toast } from 'svelte-sonner';
	import { texto, opcion, numero, firma, valoresPorDefecto } from '$lib/listing/filtros';
	import { crearEstadoUrl } from '$lib/listing/urlState';
	import BuscadorLista from '$lib/components/listing/BuscadorLista.svelte';
	import PaginadorLista from '$lib/components/listing/PaginadorLista.svelte';
	import {
		obtenerPrimas,
		obtenerPrimaPorId,
		crearPrima,
		editarPrima,
		eliminarPrima as eliminarPrimaApi,
		previewPrimas,
		encolarEnvioPrimas,
		estadoEnvioPrimas,
		notificarPrimas,
		historialEnviosPrima,
		historialNotificacionesPrima,
		togglePrimaPortalVisible,
		obtenerPrimaFirmaEnriquecida
	} from '$lib/api/nomina';
	import type { Prima, CreatePrimaPayload, PrimasStats } from '$lib/types/nomina';
	import { crearZip, nombreArchivoSeguro, nombreUnico } from '$lib/components/liquidaciones-terceros/preview/zip';
	import PrimaFormModal from '$lib/components/nomina/PrimaFormModal.svelte';
	import ModalUrlSync, { type EstadoModalURL } from '$lib/components/navigation/ModalUrlSync.svelte';
	import { generarPdfPrima } from '$lib/utils/pdfPrima';
import { socketUtils } from '$lib/socket';
	import UniverToolbar from '$lib/components/univer/UniverToolbar.svelte';
	import SelectorCanvasNomina from '$lib/components/univer/SelectorCanvasNomina.svelte';
	import {
		CheckCircle,
		Clock,
		AlertCircle,
		Download,
		Edit,
		Eye,
		Plus,
		Send,
		Sparkles,
		Trash2,
		TrendingUp,
		X,
		XCircle,
		History,
		Bell
	} from 'lucide-svelte';

	type Direccion = 'asc' | 'desc';

	// =============================================
	// FILTROS EN LA URL
	// =============================================
	/**
	 * Los mismos nombres que tenían en la pestaña (`qPrimas`, `mesPrima`…)
	 * para que los enlaces ya repartidos sigan valiendo.
	 */
	const DEFS = {
		qPrimas: texto(),
		mesPrima: texto(),
		anioPrima: texto(),
		ordenPrima: texto(),
		dirPrima: opcion<Direccion>('desc'),
		paginaPrimas: numero(1)
	};
	const estadoUrl = crearEstadoUrl(DEFS);
	let filtros = $state(estadoUrl.leerInicial());

	$effect(() => {
		void firma(DEFS, filtros);
		if (!browser) return;
		estadoUrl.escribir(
			untrack(() => page.url),
			untrack(() => filtros)
		);
	});

	/// El periodo que viaja al siguiente canvas.
	const anioSalto = $derived(Number(filtros.anioPrima) || new Date().getFullYear());
	const mesSalto = $derived(Number(filtros.mesPrima) || new Date().getMonth() + 1);

	// =============================================
	// ESTADO — PRIMAS
	// =============================================
	let primas = $state<Prima[]>([]);
	let loadingPrimas = $state(true);
	let searchPrimasTimeout: ReturnType<typeof setTimeout>;
	let selectedPrimas = $state<Set<string>>(new Set());
	let showDeletePrimaModal = $state(false);
	let primaToDelete = $state<string | null>(null);
	let showPrimaFormModal = $state(false);
	let primaToEdit = $state<Prima | null>(null);
	let savingPrima = $state(false);
	let downloadingPrimaPdf = $state<string | null>(null);
	let exportandoPrimasZip = $state(false);
	let progresoZipPrimas = $state({ hechas: 0, total: 0 });
	let portalTogglePendingIds = $state<Set<string>>(new Set());
	let updatingPrimasPortal = $state(false);

	// Preview / envío de primas (separado del de liquidaciones)
	let showPreviewPrimasModal = $state(false);
	let previewPrimaItems = $state<
		Array<{
			primaId: string;
			conductor: string;
			email: string | null;
			mes: number;
			anio: number;
			prima: number;
			prima_pendiente: number | null;
			estado: string;
			canSend: boolean;
		}>
	>([]);
	let previewPrimasLoading = $state(false);
	let sendingPrimasEmails = $state(false);
	let envioProgress = $state(0);
	let sendPrimasResults = $state<
		Array<{
			primaId: string;
			conductor: string;
			email?: string;
			status: 'enviado' | 'error';
			message?: string;
			portalLink?: string;
		}>
	>([]);
	let sendPrimasComplete = $state(false);
	let historyPrima = $state<{ prima: Prima; loading: boolean; envios: any[]; notificaciones: any[] } | null>(null);
	let notifyingPrimas = $state(false);
	const referenciasModal = $derived<EstadoModalURL[]>([
		{ key: 'form-prima', id: primaToEdit?.id, open: showPrimaFormModal },
		{ key: 'eliminar-prima', id: primaToDelete ?? undefined, open: showDeletePrimaModal },
		{ key: 'preview-primas', ids: [...selectedPrimas], open: showPreviewPrimasModal }
	]);

	function aplicarReferenciaModal(referencia: { key: string; id?: string; ids?: string[] } | null) {
		showPrimaFormModal = referencia?.key === 'form-prima';
		showDeletePrimaModal = referencia?.key === 'eliminar-prima';
		primaToDelete = showDeletePrimaModal ? (referencia?.id ?? null) : null;
		if (referencia?.key === 'form-prima') {
			primaToEdit = referencia.id
				? (primas.find((prima) => prima.id === referencia.id) ?? ({ id: referencia.id } as Prima))
				: null;
			if (referencia.id && !primas.some((prima) => prima.id === referencia.id)) {
				void obtenerPrimaPorId(referencia.id).then((respuesta) => {
					if (primaToEdit?.id === referencia.id) primaToEdit = respuesta.data;
				});
			}
		} else if (!showPrimaFormModal) primaToEdit = null;
		if (referencia?.key === 'preview-primas' && referencia.ids?.length) {
			selectedPrimas = new Set(referencia.ids);
			void abrirPreviewPrimas();
		} else if (!showPreviewPrimasModal) cerrarPreviewPrimasModal();
	}
	let paginationPrimas = $state({
		total: 0,
		page: 1,
		limit: 20,
		totalPages: 0,
		hasNext: false,
		hasPrev: false
	});
	let statsPrimas = $state<PrimasStats>({
		total: 0,
		totalPendientes: 0,
		totalPagados: 0,
		montoTotal: 0
	});

	function formatCurrency(n: number): string {
		return new Intl.NumberFormat('es-CO', {
			style: 'currency',
			currency: 'COP',
			minimumFractionDigits: 0,
			maximumFractionDigits: 0
		}).format(n);
	}

	async function cargarPrimas() {
		try {
			loadingPrimas = true;
			const params: any = { page: filtros.paginaPrimas, limit: paginationPrimas.limit };
			if (filtros.qPrimas.trim()) params.search = filtros.qPrimas.trim();
			if (filtros.mesPrima) params.mes = filtros.mesPrima;
			if (filtros.anioPrima) params.anio = filtros.anioPrima;
			if (filtros.ordenPrima) {
				params.sortBy = filtros.ordenPrima;
				params.sortOrder = filtros.dirPrima;
			}
			const t0 = performance.now();
		const r: any = await obtenerPrimas(params);
			const dt = Math.round(performance.now() - t0);
			primas = r.data?.primas || r.data || [];

			const totalFirmados = primas.filter((p: any) => {
				return (
					p.firmado === true ||
					p.firmado === 1 ||
					p.firmado === 'true' ||
					p.firmada === true ||
					p.firmada === 1 ||
					p.firmada === 'true' ||
					p.is_firmado === true ||
					(Array.isArray(p.firmas_primas) && p.firmas_primas.length > 0) ||
					p.fecha_firma != null
				);
			}).length;
			if (r.data?.pagination) paginationPrimas = { ...paginationPrimas, ...r.data.pagination };
			if (r.data?.stats) statsPrimas = r.data.stats;
			// Persistir en sessionStorage para que el mock de envío de emails
			// pueda resolver el email del conductor sin volver a la API.
			try {
				sessionStorage.setItem('primas_cache', JSON.stringify(primas));
			} catch {
				/* ignore */
			}
		} catch (e) {
			console.error('❌ [Primas] Error cargando primas:', e);
			toast.error('Error al cargar las primas');
		} finally {
			loadingPrimas = false;
		}
	}

	function clearPrimaFilters() {
		/// Sin lista de conservados: en este canvas los `DEFS` son solo los de
		/// primas, así que limpiar es limpiarlo todo.
		filtros = valoresPorDefecto(DEFS);
	}

	function togglePrimaSelection(id: string) {
		const siguiente = new Set(selectedPrimas);
		if (siguiente.has(id)) siguiente.delete(id);
		else siguiente.add(id);
		selectedPrimas = siguiente;
	}

	function abrirCrearPrima() {
		primaToEdit = null;
		showPrimaFormModal = true;
	}

	function abrirEditarPrima(p: Prima) {
		primaToEdit = p;
		showPrimaFormModal = true;
	}

	function confirmarEliminarPrima(id: string) {
		primaToDelete = id;
		showDeletePrimaModal = true;
	}

	async function eliminarPrima() {
		if (!primaToDelete) return;
		try {
			await eliminarPrimaApi(primaToDelete);
			toast.success('Prima eliminada correctamente');
			await cargarPrimas();
			showDeletePrimaModal = false;
			primaToDelete = null;
		} catch (e) {
			toast.error('Error al eliminar la prima');
		}
	}

	async function handleGuardarPrima(payload: CreatePrimaPayload) {
		try {
			savingPrima = true;
			if (primaToEdit) {
				await editarPrima(primaToEdit.id, payload);
				toast.success('Prima actualizada');
			} else {
				await crearPrima(payload);
				toast.success('Prima creada');
			}
			showPrimaFormModal = false;
			primaToEdit = null;
			await cargarPrimas();
		} catch (e: any) {
			console.error('Error guardando prima:', e);
			toast.error(e?.response?.data?.message || 'Error al guardar la prima');
		} finally {
			savingPrima = false;
		}
	}

	async function handleDescargarPdfPrima(p: Prima) {
		try {
			downloadingPrimaPdf = p.id;
			const firmas: any[] = [];
			let firmaOrigen: 'prima' | null = null;

			// 1) PRIORIDAD: Firma propia de la prima (vía endpoint enriquecido del dashboard)
			//    Este endpoint usa auth de admin, por lo que funciona aunque no haya
			//    sesión de portal del conductor. Solo cuenta la firma de esta prima.
			let firmaEnriquecida: Awaited<ReturnType<typeof obtenerPrimaFirmaEnriquecida>>;
			try {
				firmaEnriquecida = await obtenerPrimaFirmaEnriquecida(p.id);
			} catch (e: any) {
				/// Sin firma el endpoint responde `data: null`; una excepción es que
				/// NO se sabe si la hay. Antes el error iba a la consola y el PDF
				/// salía sin firma con el aviso «el conductor aún no ha firmado»,
				/// que podía ser falso: mejor no emitirlo y dejar reintentar.
				toast.error('No se pudo consultar la firma de la prima', {
					description:
						(e?.response?.data?.message || e?.message || 'Error de red') +
						'. El PDF no se generó: podría salir sin la firma del conductor.',
					action: { label: 'Reintentar', onClick: () => handleDescargarPdfPrima(p) }
				});
				return;
			}
			if (firmaEnriquecida?.presignedUrl) {
				firmas.push({
					presignedUrl: firmaEnriquecida.presignedUrl,
					fecha_firma: firmaEnriquecida.fecha_firma
				});
				firmaOrigen = 'prima';
			}

			await generarPdfPrima(p, firmas);
			if (firmas.length) {
				const msg =
					firmaOrigen === 'prima'
						? 'PDF generado con firma de prima del conductor'
					: 'PDF generado con firma de la prima';
				toast.success(msg);
			} else {
				toast('PDF generado sin firma', {
					description:
						'El desprendible incluye el sello de aprobación de la empresa y queda pendiente de firma del conductor.',
					duration: 5000
				});
			}
		} catch (e) {
			console.error('Error generando PDF de prima:', e);
			toast.error('Error al generar el PDF de prima');
		} finally {
			downloadingPrimaPdf = null;
		}
	}

	function getPrimaMesLabel(mes: number): string {
		const nombres = [
			'',
			'Enero',
			'Febrero',
			'Marzo',
			'Abril',
			'Mayo',
			'Junio',
			'Julio',
			'Agosto',
			'Septiembre',
			'Octubre',
			'Noviembre',
			'Diciembre'
		];
		return nombres[mes] || 'N/A';
	}

	function getPrimaFirmaInfo(p: Prima): { label: string; classes: string; icon: any } {
		const raw: any = p as any;
		const firmadoFlag =
			raw?.firmado === true ||
			raw?.firmado === 1 ||
			raw?.firmado === 'true' ||
			raw?.firmada === true ||
			raw?.firmada === 1 ||
			raw?.firmada === 'true' ||
			raw?.is_firmado === true ||
			(typeof raw?.firmas_primas_count === 'number' && raw.firmas_primas_count > 0) ||
			(Array.isArray(raw?.firmas_primas) && raw.firmas_primas.length > 0) ||
			raw?.fecha_firma != null;

		if (firmadoFlag) {
			return {
				label: 'Firmado',
				classes: 'bg-[rgba(22, 163, 74,0.10)] text-[var(--emerald-700)]',
				icon: CheckCircle
			};
		}
		return {
				label: 'Pendiente de firmar',
			classes: 'bg-[var(--bg-base)] text-[var(--text-muted)]',
			icon: XCircle
		};
	}

	// ── Selección / Bulk actions / Preview / Envío (primas) ─────────
	function togglePrimaSelectAll() {
		selectedPrimas =
			selectedPrimas.size === primas.length ? new Set() : new Set(primas.map((p) => p.id));
	}

	async function handleBulkTogglePrimaVisible(visible: boolean) {
		if (selectedPrimas.size === 0) {
			toast.error('Selecciona al menos una prima');
			return;
		}
		try {
			updatingPrimasPortal = true;
			const ids = Array.from(selectedPrimas);
			await togglePrimaPortalVisible(ids, visible);
			primas = primas.map((prima) => ids.includes(prima.id) ? { ...prima, visible_portal: visible } : prima);
			toast.success(
				`${ids.length} prima(s) ${visible ? 'visibles en portal' : 'ocultas del portal'}`
			);
		} catch (err: any) {
			toast.error(err?.response?.data?.message || 'Error al cambiar visibilidad');
		} finally {
			updatingPrimasPortal = false;
		}
	}

	async function handleTogglePrimaVisible(id: string) {
		const pendientes = new Set(portalTogglePendingIds);
		pendientes.add(id);
		portalTogglePendingIds = pendientes;
		try {
			const visible = primas.find((prima) => prima.id === id)?.visible_portal === false;
			await togglePrimaPortalVisible([id], visible);
			primas = primas.map((prima) => prima.id === id ? { ...prima, visible_portal: visible } : prima);
			toast.success(visible ? 'Prima visible en el portal del conductor' : 'Prima oculta del portal del conductor');
		} catch (err: any) {
			toast.error(err?.response?.data?.message || 'Error al cambiar visibilidad');
		} finally {
			const pendientesFinales = new Set(portalTogglePendingIds);
			pendientesFinales.delete(id);
			portalTogglePendingIds = pendientesFinales;
		}
	}

	function nombrePeriodoPrima(prima: Pick<Prima, 'mes' | 'anio'>): string {
		if (prima.mes === 6) return `Primer semestre ${prima.anio}`;
		if (prima.mes === 12) return `Segundo semestre ${prima.anio}`;
		return `${getPrimaMesLabel(prima.mes)} ${prima.anio}`;
	}

	function bytesDesdeBase64(base64: string): Uint8Array {
		const binario = atob(base64);
		const bytes = new Uint8Array(binario.length);
		for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
		return bytes;
	}

	function descargarBlob(blob: Blob, nombre: string) {
		const url = URL.createObjectURL(blob);
		const enlace = document.createElement('a');
		enlace.href = url;
		enlace.download = nombre;
		document.body.appendChild(enlace);
		enlace.click();
		enlace.remove();
		setTimeout(() => URL.revokeObjectURL(url), 60_000);
	}

	async function descargarZipPrimas() {
		const ids = Array.from(selectedPrimas);
		if (!ids.length) {
			toast.error('Selecciona las primas que quieres exportar');
			return;
		}

		exportandoPrimasZip = true;
		progresoZipPrimas = { hechas: 0, total: ids.length };
		const entradas: Array<{ nombre: string; datos: Uint8Array }> = [];
		const fallidas: string[] = [];
		const nombresUsados = new Set<string>();
		const periodosZip = new Set<string>();

		try {
			for (let indice = 0; indice < ids.length; indice++) {
				const id = ids[indice];
				let prima = primas.find((item) => item.id === id);
				try {
					if (!prima) prima = (await obtenerPrimaPorId(id)).data;
					if (!prima) throw new Error('Prima no encontrada');

					const nombrePersona = `${prima.conductor?.nombre ?? ''} ${prima.conductor?.apellido ?? ''}`.trim() || 'Conductor';
					const identificacion = prima.conductor?.numero_identificacion || prima.conductor?.cedula || 'sin-identificacion';
					const periodo = nombrePeriodoPrima(prima);
					const firmaPrima = await obtenerPrimaFirmaEnriquecida(prima.id);
					const base64 = await generarPdfPrima(
						prima,
						firmaPrima?.presignedUrl ? [{ presignedUrl: firmaPrima.presignedUrl, fecha_firma: firmaPrima.fecha_firma }] : [],
						'base64'
					);
					if (!base64) throw new Error('El PDF no se generó');

					const nombreBase = nombreArchivoSeguro(
						`${nombrePersona} - Prima ${periodo} - CC ${identificacion}`
					).slice(0, 110);
					const nombreUnicoBase = nombreUnico(nombreBase, nombresUsados);
					entradas.push({ nombre: `${nombreUnicoBase}.pdf`, datos: bytesDesdeBase64(base64) });
					periodosZip.add(periodo);
				} catch (error: any) {
					fallidas.push(`${prima?.conductor?.nombre ?? id}: ${error?.message || 'No se pudo generar el PDF'}`);
				}
				progresoZipPrimas = { hechas: indice + 1, total: ids.length };
			}

			if (!entradas.length) throw new Error('No se pudo generar ningún PDF de la selección.');

			const etiquetaPeriodo = periodosZip.size === 1 ? Array.from(periodosZip)[0] : 'Seleccionadas';
			const partesFecha = new Intl.DateTimeFormat('en-CA', {
				timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit'
			}).formatToParts(new Date());
			const fechaHoy = `${partesFecha.find((p) => p.type === 'year')?.value}-${partesFecha.find((p) => p.type === 'month')?.value}-${partesFecha.find((p) => p.type === 'day')?.value}`;
			descargarBlob(crearZip(entradas), `${nombreArchivoSeguro(`Desprendibles_Prima_${etiquetaPeriodo}_${fechaHoy}`)}.zip`);
			if (fallidas.length) {
				toast.success(`ZIP descargado: ${entradas.length} PDF(s)`, {
					description: `${fallidas.length} prima(s) se omitieron. ${fallidas.slice(0, 2).join(' · ')}`
				});
			} else {
				toast.success(`ZIP descargado con ${entradas.length} PDF(s)`);
			}
		} catch (error: any) {
			toast.error(error?.message || 'No fue posible generar el ZIP de primas');
		} finally {
			exportandoPrimasZip = false;
			progresoZipPrimas = { hechas: 0, total: 0 };
		}
	}

	async function abrirPreviewPrimas() {
		if (selectedPrimas.size === 0) {
			toast.error('Selecciona al menos una prima');
			return;
		}
		try {
			previewPrimasLoading = true;
			sendPrimasComplete = false;
			sendPrimasResults = [];
			showPreviewPrimasModal = true;
			const r = await previewPrimas(Array.from(selectedPrimas));
			previewPrimaItems = r.items ?? [];
		} catch (err: any) {
			toast.error('Error al cargar la vista previa de primas');
			showPreviewPrimasModal = false;
		} finally {
			previewPrimasLoading = false;
		}
	}

	async function confirmarEnvioPrimas() {
		const idsToSend = previewPrimaItems.filter((p) => p.canSend).map((p) => p.primaId);
		if (idsToSend.length === 0) {
			toast.error('No hay conductores con email válido');
			return;
		}
		let unsubscribeProgress: (() => void) | undefined;
		let unsubscribeComplete: (() => void) | undefined;
		try {
			sendingPrimasEmails = true;
			envioProgress = 0;
			const { job_id } = await encolarEnvioPrimas(idsToSend);
			const onProgress = (event: any) => { if (event?.job_id === job_id) envioProgress = Number(event.progress) || envioProgress; };
			const onComplete = (event: any) => { if (event?.job_id === job_id) envioProgress = 100; };
			unsubscribeProgress = socketUtils.on('envio-primas:progress', onProgress);
			unsubscribeComplete = socketUtils.on('envio-primas:complete', onComplete);
			let estado = await estadoEnvioPrimas(job_id);
			while (estado.status === 'queued' || estado.status === 'running') {
				await new Promise((resolve) => setTimeout(resolve, 800));
				estado = await estadoEnvioPrimas(job_id);
				envioProgress = Math.max(envioProgress, Number(estado.progress) || 0);
			}
			if (estado.status === 'error') throw new Error(estado.error || 'Falló el envío en cola.');
			sendPrimasResults = (estado.result as any[] ?? []).map((item) => ({
				primaId: item.primaId,
				conductor: item.conductor,
				email: item.email,
				status: item.estado === 'ENVIADO' ? 'enviado' as const : 'error' as const,
				message: item.error,
				portalLink: item.portalLink
			}));
			sendPrimasComplete = true;
			const ok = sendPrimasResults.filter((r) => r.status === 'enviado').length;
			const err = sendPrimasResults.filter((r) => r.status === 'error').length;
			toast.success(`${ok} email(s) enviado(s)${err ? `, ${err} con error` : ''}`);
			selectedPrimas = new Set();
		} catch (err: any) {
			toast.error(err?.response?.data?.message || err?.message || 'Error al enviar primas');
		} finally {
			unsubscribeProgress?.();
			unsubscribeComplete?.();
			envioProgress = 0;
			sendingPrimasEmails = false;
		}
	}

	async function notificarSeleccionPrimas() {
		const ids = [...selectedPrimas];
		if (!ids.length) return toast.error('Selecciona al menos una prima');
		try {
			notifyingPrimas = true;
			const r = await notificarPrimas(ids);
			toast.success(`Aviso in app registrado para ${r.total} prima(s). Puedes repetirlo cuando lo necesites.`);
			selectedPrimas = new Set();
		} catch (error: any) {
			toast.error(error?.response?.data?.message || 'No se pudieron enviar los avisos in app');
		} finally {
			notifyingPrimas = false;
		}
	}

	async function abrirHistorialPrima(prima: Prima) {
		historyPrima = { prima, loading: true, envios: [], notificaciones: [] };
		try {
			const [envios, notificaciones] = await Promise.all([
				historialEnviosPrima(prima.id),
				historialNotificacionesPrima(prima.id)
			]);
			if (historyPrima?.prima.id === prima.id) historyPrima = { prima, loading: false, envios, notificaciones };
		} catch (error: any) {
			toast.error(error?.response?.data?.message || 'No se pudo cargar el historial de envíos');
			if (historyPrima?.prima.id === prima.id) historyPrima = { ...historyPrima, loading: false };
		}
	}

	function cerrarPreviewPrimasModal() {
		showPreviewPrimasModal = false;
		previewPrimaItems = [];
		sendPrimasResults = [];
		sendPrimasComplete = false;
	}

	onMount(cargarPrimas);

	function volver() {
		goto('/dashboard/nomina/canvas');
	}

	/**
	 * Gancho del «Ir a…». Este canvas escribe, así que un formulario abierto o
	 * un envío en curso son trabajo que se perdería sin avisar.
	 */
	async function antesDeSalir(): Promise<boolean> {
		if (showPrimaFormModal || showPreviewPrimasModal) {
			return confirmarEliminacion({
				title: '¿Salir del canvas igualmente?',
				message: 'Hay una prima abierta sin guardar.',
				confirmText: 'Salir sin guardar'
			});
		}
		if (sendingPrimasEmails) {
			return confirmar({
				title: '¿Salir del canvas igualmente?',
				message: 'Hay un envío de primas en curso.',
				tone: 'warning',
				mascot: 'procesando',
				confirmText: 'Salir'
			});
		}
		return true;
	}
</script>

<svelte:head><title>Primas de Nómina · Cotransmeq</title></svelte:head>

<UniverToolbar
	title="PRIMAS"
	subtitle="{statsPrimas.total} prima(s)  ·  {statsPrimas.totalPendientes} pendiente(s)"
	onBack={volver}
	backLabel="Liquidaciones"
>
	{#snippet actions()}
		<SelectorCanvasNomina actual="primas" anio={anioSalto} mes={mesSalto} onSalir={antesDeSalir} />
	{/snippet}
</UniverToolbar>

<div class="primas-canvas">
	<!-- Estadísticas -->
	<div class="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
		<div class="stat-card">
			<div class="flex items-center justify-between">
				<div class="min-w-0">
					<p class="stat-label">Total Primas</p>
					<p class="stat-value">{statsPrimas.total}</p>
				</div>
				<div
					class="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-[rgba(22, 163, 74,0.10)]"
				>
					<Sparkles class="h-5 w-5 text-[var(--emerald-600)]" />
				</div>
			</div>
		</div>
		<div class="stat-card">
			<div class="flex items-center justify-between">
				<div class="min-w-0">
					<p class="stat-label">Pendiente de firma</p>
					<p class="stat-value">{primas.filter((p: any) => !p.firmado).length}</p>
				</div>
				<div
					class="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-[rgba(234,179,8,0.12)]"
				>
					<Clock class="h-5 w-5 text-[#A16207]" />
				</div>
			</div>
		</div>
		<div class="stat-card">
			<div class="flex items-center justify-between">
				<div class="min-w-0">
					<p class="stat-label">Firmadas</p>
					<p class="stat-value">{primas.filter((p: any) => !!p.firmado).length}</p>
				</div>
				<div
					class="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-[rgba(34,197,94,0.12)]"
				>
					<CheckCircle class="h-5 w-5 text-[#16A34A]" />
				</div>
			</div>
		</div>
		<div class="stat-card">
			<div class="flex items-center justify-between">
				<div class="min-w-0">
					<p class="stat-label">Monto Total</p>
					<p class="stat-value">{formatCurrency(statsPrimas.montoTotal)}</p>
				</div>
				<div
					class="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-[rgba(245,158,11,0.12)]"
				>
					<TrendingUp class="h-5 w-5 text-[#D97706]" />
				</div>
			</div>
		</div>
	</div>

	<!-- Búsqueda y filtros -->
	<div class="page-card mb-4">
		<div class="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
			<div class="flex flex-1 flex-wrap items-center gap-3">
				<div class="min-w-0 flex-1">
					<BuscadorLista
						bind:valor={filtros.qPrimas}
						onBuscar={(termino) => {
							filtros.qPrimas = termino;
							filtros.paginaPrimas = 1;
						}}
						placeholder="Buscar por conductor o cédula..."
					/>
				</div>
				<select
					bind:value={filtros.mesPrima}
					class="input-glow rounded-xl border border-[var(--border-default)] bg-white px-3 py-2 text-sm"
				>
					<option value="">Todos los meses</option>
					{#each Array.from({ length: 12 }, (_, i) => i + 1) as m}
						<option value={m}>{getPrimaMesLabel(m)}</option>
					{/each}
				</select>
				<input
					type="number"
					bind:value={filtros.anioPrima}
					placeholder="Año"
					min="2000"
					max="2100"
					class="input-glow w-24 rounded-xl border border-[var(--border-default)] bg-white px-3 py-2 text-sm"
				/>
				{#if filtros.qPrimas || filtros.mesPrima || filtros.anioPrima}
					<button
						onclick={clearPrimaFilters}
						class="btn-secondary min-h-0 px-3 py-2"
						>✕ Limpiar</button
					>
				{/if}
			</div>
			<div class="flex items-center gap-2">
				{#if selectedPrimas.size > 0}
					<span class="font-mono-meta text-[0.65rem] text-[var(--text-muted)]"
						>{selectedPrimas.size} sel.</span
					>
					<button
						onclick={togglePrimaSelectAll}
						class="text-xs font-semibold text-[var(--emerald-600)] underline transition-colors hover:text-[var(--emerald-700)]"
					>
						{selectedPrimas.size === primas.length ? 'Deseleccionar' : 'Seleccionar todo'}
					</button>
					<div class="h-4 w-px bg-[var(--border-default)]"></div>
					<button
						onclick={() => handleBulkTogglePrimaVisible(true)}
						class="btn-secondary min-h-0 gap-1.5 px-2.5 py-1.5 text-xs"
						title="Hacer visibles en el portal"
					>
						<Eye class="h-3.5 w-3.5" />Mostrar
					</button>
					<button
						onclick={() => handleBulkTogglePrimaVisible(false)}
						class="btn-secondary min-h-0 gap-1.5 px-2.5 py-1.5 text-xs"
						title="Ocultar del portal"
					>
						<XCircle class="h-3.5 w-3.5" />Ocultar
					</button>
					<button
						onclick={notificarSeleccionPrimas}
						disabled={notifyingPrimas}
						class="btn-secondary min-h-0 gap-1.5 px-2.5 py-1.5 text-xs"
						title="Enviar aviso in app, separado del correo"
					>
						<Bell class="h-3.5 w-3.5" />{notifyingPrimas ? 'Notificando…' : 'Notificar en app'}
					</button>
					<button
						onclick={descargarZipPrimas}
						disabled={exportandoPrimasZip}
						class="btn-secondary min-h-0 gap-1.5 px-2.5 py-1.5 text-xs disabled:cursor-wait disabled:opacity-60"
						title="Descargar los desprendibles seleccionados en un ZIP"
					>
						<Download class="h-3.5 w-3.5" />{exportandoPrimasZip ? `Preparando ${progresoZipPrimas.hechas}/${progresoZipPrimas.total}…` : `Descargar ZIP (${selectedPrimas.size})`}
					</button>
					<button
						onclick={abrirPreviewPrimas}
						class="btn-primary min-h-0 gap-1.5 px-3 py-1.5 text-xs"
					>
						<Send class="h-3.5 w-3.5" />Enviar ({selectedPrimas.size})
					</button>
				{:else}
					<button onclick={abrirCrearPrima} class="btn-primary apple-transition">
						<Plus class="h-4 w-4" /> Nueva Prima
					</button>
				{/if}
			</div>
		</div>
	</div>

	<!-- Tabla de primas -->
	<div class="table-card">
		{#if loadingPrimas}
			<CargaMascota texto="Cargando primas…" />
		{:else if primas.length === 0}
			<div class="py-16 text-center">
				<div
					class="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-[var(--bg-base)]"
				>
					<Sparkles class="h-8 w-8 text-[var(--text-very-muted)]" />
				</div>
				<h3 class="mb-1 text-lg font-semibold text-[var(--text-primary)]">Sin primas</h3>
				<p class="mb-4 text-sm text-[var(--text-muted)]">
					{filtros.qPrimas || filtros.mesPrima || filtros.anioPrima
						? 'No hay resultados para los filtros aplicados.'
						: 'Aún no hay primas registradas.'}
				</p>
				{#if !filtros.qPrimas && !filtros.mesPrima && !filtros.anioPrima}
					<button onclick={abrirCrearPrima} class="btn-primary apple-transition">
						Crear primera prima
					</button>
				{/if}
			</div>
		{:else}
			<div class="overflow-x-auto">
				<table class="w-full text-xs">
					<thead class="table-header">
						<tr>
							<th class="w-10 text-left">
								<input
									type="checkbox"
									checked={primas.length > 0 && selectedPrimas.size === primas.length}
									onchange={togglePrimaSelectAll}
									class="h-3.5 w-3.5 cursor-pointer rounded border-[var(--border-default)] accent-[var(--emerald-500)]"
								/>
							</th>
							<th class="text-left">Conductor</th>
							<th class="text-center">Periodo</th>
							<th class="text-center">Días</th>
							<th class="text-right">Prima</th>
							<th class="text-right">Saldo pendiente</th>
							<th class="text-center">Estado de firma</th>
							<th class="text-center">Portal</th>
							<th class="text-center">Acciones</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-[var(--border-subtle)]">
						{#each primas as p (p.id)}
							{@const firma = getPrimaFirmaInfo(p)}
							{@const IconoFirma = firma.icon}
							<tr
								class="table-row border-l-2 {selectedPrimas.has(p.id)
									? '!border-l-[var(--emerald-500)] !bg-[rgba(22, 163, 74,0.08)]'
									: 'border-l-transparent'}"
							>
								<td class="w-10 px-3 py-2.5">
									<input
										type="checkbox"
										checked={selectedPrimas.has(p.id)}
										onchange={() => togglePrimaSelection(p.id)}
										class="h-3.5 w-3.5 cursor-pointer rounded border-[var(--border-default)] accent-[var(--emerald-500)]"
									/>
								</td>
								<td class="px-3 py-2.5">
									<p class="text-xs font-semibold text-[var(--text-primary)]">
										{p.conductor?.nombre || 'N/A'}
										{p.conductor?.apellido || ''}
									</p>
									<p class="font-mono-meta text-[0.65rem] text-[var(--text-muted)]">
										CC: {(p.conductor as any)?.numero_identificacion || p.conductor?.cedula || '—'}
									</p>
								</td>
								<td class="px-3 py-2.5 text-center">
									<p class="font-mono-meta text-[0.7rem] text-[var(--emerald-700)]">
										{getPrimaMesLabel(p.mes)}
										{p.anio}
									</p>
								</td>
								<td class="px-3 py-2.5 text-center">
									<p class="text-sm font-semibold text-[var(--text-primary)]">
										{p.tiempo_trabajado_dias ?? 0}
									</p>
								</td>
								<td class="px-3 py-2.5 text-right">
									<p class="text-sm font-bold text-[var(--text-primary)]">
										{formatCurrency(p.prima)}
									</p>
								</td>
								<td class="px-3 py-2.5 text-right">
									{#if p.prima_pendiente && Number(p.prima_pendiente) > 0}
										<p class="text-sm font-semibold text-[var(--emerald-600)]">
											+{formatCurrency(p.prima_pendiente)}
										</p>
									{:else}
										<p class="text-[10px] text-[var(--text-very-muted)]">—</p>
									{/if}
								</td>
								<td class="px-3 py-2.5 text-center">
									<span
										class="status-pill {firma.classes}"
										title={p.firmado
											? 'Prima firmada por el conductor'
											: 'Pendiente de firma del conductor'}
									>
										<IconoFirma class="h-3 w-3" />
										{firma.label}
									</span>
								</td>
								<td class="px-3 py-2.5 text-center">
									<div class="flex flex-col items-center gap-1">
										<button
											type="button"
											role="switch"
											aria-checked={p.visible_portal !== false}
											onclick={() => handleTogglePrimaVisible(p.id)}
											disabled={portalTogglePendingIds.has(p.id) || updatingPrimasPortal}
											class="relative inline-flex h-5 w-9 items-center rounded-full transition-colors disabled:cursor-wait disabled:opacity-60"
											style:background-color={p.visible_portal === false ? '#CBD5D1' : 'var(--emerald-600)'}
											title={p.visible_portal === false ? 'Mostrar en el portal del conductor' : 'Ocultar del portal del conductor'}
										>
											<span class="sr-only">{p.visible_portal === false ? 'Mostrar en portal' : 'Ocultar del portal'}</span>
											<span class="h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform" style:transform={p.visible_portal === false ? 'translateX(3px)' : 'translateX(19px)'}></span>
										</button>
										<span class="status-pill {p.visible_portal === false ? '!bg-[rgba(0,0,0,0.05)] !text-[var(--text-muted)]' : '!bg-[rgba(22,163,74,0.10)] !text-[#166534]'}">
											{p.visible_portal === false ? 'Oculta en portal' : 'Visible en portal'}
										</span>
									</div>
								</td>
								<td class="px-3 py-2.5">
									<div class="flex items-center justify-center gap-1">
										<button
											onclick={() => abrirHistorialPrima(p)}
											class="apple-transition rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[rgba(22,163,74,0.08)] hover:text-[var(--emerald-600)]"
											title="Historial de correos y avisos in app"
										>
											<History class="h-3.5 w-3.5" />
										</button>
										<button
											onclick={() => handleDescargarPdfPrima(p)}
											disabled={downloadingPrimaPdf === p.id}
											class="apple-transition rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[rgba(22, 163, 74,0.08)] hover:text-[var(--emerald-600)] disabled:opacity-50"
											title="Descargar PDF de Prima"
										>
											{#if downloadingPrimaPdf === p.id}
												<div
													class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[var(--emerald-500)] border-t-transparent"
												></div>
											{:else}
												<Download class="h-3.5 w-3.5" />
											{/if}
										</button>
										<button
											onclick={() => abrirEditarPrima(p)}
											class="apple-transition rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[rgba(37,99,235,0.08)] hover:text-[#2563EB]"
											title="Editar"
										>
											<Edit class="h-3.5 w-3.5" />
										</button>
										<button
											onclick={() => confirmarEliminarPrima(p.id)}
											class="apple-transition rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[rgba(220,38,38,0.08)] hover:text-[#DC2626]"
											title="Eliminar"
										>
											<Trash2 class="h-3.5 w-3.5" />
										</button>
									</div>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>

			<!-- La pestaña de primas tenía estado de paginación —el servidor
				     devuelve 20 por página— pero NINGÚN paginador en pantalla:
				     de la prima 21 en adelante no había forma de llegar. -->
			<PaginadorLista
				pagina={filtros.paginaPrimas}
				total={paginationPrimas.total}
				porPagina={paginationPrimas.limit}
				nombreItems="primas"
				cargando={loadingPrimas}
				onCambiar={(p) => (filtros.paginaPrimas = p)}
			/>
		{/if}
	</div>

	<ModalUrlSync referencias={referenciasModal} onCambio={aplicarReferenciaModal} />
	<!-- Modal Eliminar Prima -->
	{#if showDeletePrimaModal}
		<div
			class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
		>
			<div class="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
				<div class="mb-4 flex items-center gap-3">
					<div
						class="flex h-10 w-10 items-center justify-center rounded-full bg-[rgba(220,38,38,0.10)]"
					>
						<AlertCircle class="h-5 w-5 text-[#DC2626]" />
					</div>
					<h3 class="text-lg font-semibold text-[var(--text-primary)]">Eliminar Prima</h3>
				</div>
				<p class="mb-6 text-sm text-[var(--text-muted)]">
					¿Está seguro que desea eliminar esta prima? Esta acción no se puede deshacer.
				</p>
				<div class="flex justify-end gap-2">
					<button
						onclick={() => {
							showDeletePrimaModal = false;
							primaToDelete = null;
						}}
						class="btn-secondary"
						>Cancelar</button
					>
					<button
						onclick={eliminarPrima}
						class="btn-danger"
						>Eliminar</button
					>
				</div>
			</div>
		</div>
	{/if}

	<!-- Modal Crear/Editar Prima -->
	<PrimaFormModal
		show={showPrimaFormModal}
		prima={primaToEdit}
		loading={savingPrima}
		onClose={() => {
			showPrimaFormModal = false;
			primaToEdit = null;
		}}
		onSubmit={handleGuardarPrima}
	/>
</div>

<!-- MODAL: PREVIEW / ENVÍO DE PRIMAS                         -->
<!-- ═══════════════════════════════════════════════════════ -->
{#if showPreviewPrimasModal}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
		onclick={cerrarPreviewPrimasModal}
		onkeydown={(e) => e.key === 'Escape' && cerrarPreviewPrimasModal()}
		role="button"
		tabindex="-1"
	>
		<div
			class="confirm-card relative mx-4 flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden p-0"
			onclick={(e) => e.stopPropagation()}
			onkeydown={() => {}}
			role="dialog"
			tabindex="0"
		>
			<!-- Header -->
			<div
				class="flex items-center justify-between border-b border-[var(--border-subtle)] bg-gradient-to-r from-[#F59E0B] to-[#D97706] px-6 py-4"
			>
				<div class="flex items-center gap-3">
					<div class="flex h-10 w-10 items-center justify-center rounded-full bg-white/20">
						<Sparkles class="h-5 w-5 text-white" />
					</div>
					<div>
						<h2 class="text-lg font-semibold text-white">Enviar Primas</h2>
						<p class="text-sm text-white/80">Vista previa de liquidaciones de prima por email</p>
					</div>
				</div>
				<button
					onclick={cerrarPreviewPrimasModal}
					class="apple-transition rounded-full p-1.5 text-white/80 hover:bg-white/20 hover:text-white"
				>
					<X class="h-5 w-5" />
				</button>
			</div>

			<!-- Body -->
			<div class="flex-1 overflow-y-auto bg-white p-6">
				{#if previewPrimasLoading}
					<CargaMascota texto="Cargando datos de conductores…" />
				{:else if sendPrimasComplete}
					<div class="space-y-3">
						<div
							class="mb-4 flex items-center gap-3 rounded-xl border border-[rgba(245,158,11,0.25)] bg-[rgba(245,158,11,0.06)] p-4"
						>
							<CheckCircle class="h-6 w-6 flex-shrink-0 text-[#D97706]" />
							<div>
								<p class="font-semibold text-[var(--text-primary)]">Envío de primas completado</p>
								<p class="text-sm text-[var(--text-secondary)]">
									{sendPrimasResults.filter((r) => r.status === 'enviado').length} enviado(s),
									{sendPrimasResults.filter((r) => r.status === 'error').length} error(es)
								</p>
							</div>
						</div>
						{#each sendPrimasResults as result}
							<div
								class="list-card flex items-center gap-3 p-3 {result.status === 'error'
									? '!border-[rgba(220,38,38,0.25)] !bg-[rgba(220,38,38,0.04)]'
									: ''}"
							>
								{#if result.status === 'enviado'}
									<CheckCircle class="h-5 w-5 flex-shrink-0 text-[#D97706]" />
								{:else}
									<XCircle class="h-5 w-5 flex-shrink-0 text-[#DC2626]" />
								{/if}
								<div class="min-w-0 flex-1">
									<p class="truncate text-sm font-semibold text-[var(--text-primary)]">
										{result.conductor}
									</p>
									<p class="truncate text-xs text-[var(--text-muted)]">
										{result.email || 'Sin email'}
									</p>
								</div>
								{#if result.status === 'error'}
									<span class="status-pill !bg-[rgba(220,38,38,0.10)] !text-[#991B1B]"
										>{result.message}</span
									>
								{:else}
									<span class="status-pill !bg-[rgba(245,158,11,0.10)] !text-[#92400E]"
										>Enviado</span
									>
								{/if}
							</div>
						{/each}
					</div>
				{:else}
					<div class="mb-4 flex items-center gap-4">
						<div
							class="flex items-center gap-2 rounded-xl border border-[rgba(245,158,11,0.25)] bg-[rgba(245,158,11,0.06)] px-3 py-2"
						>
							<CheckCircle class="h-4 w-4 text-[#D97706]" />
							<span class="text-sm font-semibold text-[#92400E]"
								>{previewPrimaItems.filter((p) => p.canSend).length} con email</span
							>
						</div>
						{#if previewPrimaItems.filter((p) => !p.canSend).length > 0}
							<div
								class="flex items-center gap-2 rounded-xl border border-[rgba(245,158,11,0.25)] bg-[rgba(245,158,11,0.06)] px-3 py-2"
							>
								<AlertCircle class="h-4 w-4 text-[#D97706]" />
								<span class="text-sm font-semibold text-[#92400E]"
									>{previewPrimaItems.filter((p) => !p.canSend).length} sin email</span
								>
							</div>
						{/if}
					</div>

					<div class="overflow-hidden rounded-xl border border-[var(--border-subtle)]">
						<table class="w-full text-sm">
							<thead class="table-header">
								<tr>
									<th class="text-left">Conductor</th>
									<th class="text-left">Email</th>
									<th class="text-center">Periodo</th>
									<th class="text-right">Monto</th>
									<th class="text-center">Estado</th>
								</tr>
							</thead>
							<tbody class="divide-y divide-[var(--border-subtle)]">
								{#each previewPrimaItems as item}
									<tr class="table-row">
										<td class="px-4 py-3 text-sm font-semibold text-[var(--text-primary)]">
											{item.conductor}
										</td>
										<td class="px-4 py-3 text-sm text-[var(--text-secondary)]">
											{#if item.email}
												<span>{item.email}</span>
											{:else}
												<span class="text-xs text-[var(--text-very-muted)] italic">Sin email</span>
											{/if}
										</td>
										<td
											class="font-mono-meta px-4 py-3 text-center text-[0.7rem] text-[var(--emerald-700)]"
										>
											{getPrimaMesLabel(item.mes)}
											{item.anio}
										</td>
										<td class="px-4 py-3 text-right text-sm font-bold text-[var(--text-primary)]">
											{formatCurrency(item.prima + (item.prima_pendiente || 0))}
										</td>
										<td class="px-4 py-3 text-center">
											{#if item.canSend}
												<span class="status-pill !bg-[rgba(245,158,11,0.10)] !text-[#92400E]"
													>Listo</span
												>
											{:else}
												<span class="status-pill !bg-[rgba(0,0,0,0.04)] !text-[var(--text-muted)]"
													>Sin email</span
												>
											{/if}
										</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{/if}
			</div>

			<!-- Footer -->
			<div
				class="flex items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--bg-base)] px-6 py-4"
			>
				{#if sendPrimasComplete}
					<div></div>
					<button onclick={cerrarPreviewPrimasModal} class="btn-secondary apple-transition">
						Cerrar
					</button>
				{:else}
					<p class="text-xs text-[var(--text-muted)]">
						Se enviará un email con link al Portal del Conductor
						<span class="text-[#D97706]">(highlight de prima)</span>
					</p>
					<div class="flex items-center gap-3">
						<button
							onclick={cerrarPreviewPrimasModal}
							disabled={sendingPrimasEmails}
							class="btn-secondary"
						>
							Cancelar
						</button>
						<button
							onclick={confirmarEnvioPrimas}
							disabled={sendingPrimasEmails ||
								previewPrimaItems.filter((p) => p.canSend).length === 0}
							class="btn-primary"
						>
							{#if sendingPrimasEmails}
								<div
									class="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"
								></div>
								En cola… {envioProgress}%
							{:else}
								<Send class="h-4 w-4" />
								Enviar {previewPrimaItems.filter((p) => p.canSend).length} Email(s)
							{/if}
						</button>
					</div>
				{/if}
			</div>
		</div>
	</div>
{/if}

{#if historyPrima}
	<div class="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm" role="presentation" onclick={() => (historyPrima = null)}>
		<section class="confirm-card relative max-h-[85vh] w-full max-w-3xl overflow-y-auto p-0" role="dialog" aria-modal="true" aria-label="Historial de envíos de prima" onclick={(event) => event.stopPropagation()}>
			<header class="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-base)] px-5 py-4">
				<div>
					<p class="text-xs font-semibold uppercase tracking-wide text-[var(--emerald-700)]">Historial de comunicaciones</p>
					<h2 class="text-lg font-semibold text-[var(--text-primary)]">{historyPrima.prima.conductor?.nombre} {historyPrima.prima.conductor?.apellido} · {getPrimaMesLabel(historyPrima.prima.mes)} {historyPrima.prima.anio}</h2>
				</div>
				<button class="btn-secondary min-h-0 px-3 py-2" onclick={() => (historyPrima = null)}><X class="h-4 w-4" />Cerrar</button>
			</header>
			<div class="space-y-6 p-5">
				{#if historyPrima.loading}
					<CargaMascota texto="Cargando historial…" />
				{:else}
					<section>
						<h3 class="mb-2 flex items-center gap-2 font-semibold text-[var(--text-primary)]"><Send class="h-4 w-4" />Correos enviados</h3>
						{#if historyPrima.envios.length}
							<div class="space-y-2">
								{#each historyPrima.envios as envio (envio.id)}
									<div class="list-card flex flex-wrap items-center justify-between gap-3 p-3">
										<div><p class="text-sm font-semibold">{envio.email_destino}</p><p class="text-xs text-[var(--text-muted)]">{envio.asunto} · {new Date(envio.created_at).toLocaleString('es-CO')}</p>{#if envio.error}<p class="mt-1 text-xs text-red-700">{envio.error}</p>{/if}</div>
										<span class="status-pill {envio.estado === 'ENVIADO' ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}">{envio.estado}</span>
									</div>
								{/each}
							</div>
						{:else}<p class="text-sm text-[var(--text-muted)]">Aún no se han enviado correos.</p>{/if}
					</section>
					<section>
						<h3 class="mb-2 flex items-center gap-2 font-semibold text-[var(--text-primary)]"><Bell class="h-4 w-4" />Avisos in app</h3>
						{#if historyPrima.notificaciones.length}
							<div class="space-y-2">
								{#each historyPrima.notificaciones as aviso (aviso.id)}
									<div class="list-card flex flex-wrap items-center justify-between gap-3 p-3">
										<div><p class="text-sm font-semibold">{aviso.titulo}</p><p class="text-xs text-[var(--text-muted)]">{aviso.cuerpo} · {new Date(aviso.created_at).toLocaleString('es-CO')}</p>{#if aviso.error_push}<p class="mt-1 text-xs text-amber-800">{aviso.error_push}</p>{/if}</div>
										<span class="status-pill bg-[var(--bg-base)] text-[var(--text-secondary)]">{aviso.estado_push}</span>
									</div>
								{/each}
							</div>
						{:else}<p class="text-sm text-[var(--text-muted)]">Aún no se han enviado avisos in app.</p>{/if}
					</section>
				{/if}
			</div>
		</section>
	</div>
{/if}

<style>
	/* El canvas se queda el alto restante del shell y hace su propio scroll:
	   sin esto las tablas largas empujarían el toolbar fuera del viewport. */
	.primas-canvas {
		flex: 1 1 auto;
		min-height: 0;
		overflow-y: auto;
		padding: 1.25rem;
		background: var(--bg-base);
	}
</style>
