<script lang="ts">
	import { onMount, onDestroy, tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { toast } from 'svelte-sonner';
	import { get } from 'svelte/store';
	import { FileDown, RefreshCw } from 'lucide-svelte';
	import {
		BooleanNumber,
		HorizontalAlign,
		LocaleType,
		VerticalAlign,
		WrapStrategy,
		type ICellData,
		type IStyleData,
		type IWorkbookData
	} from '@univerjs/core';
	import UniverToolbar from '$lib/components/univer/UniverToolbar.svelte';
	import UniverCanvasHost from '$lib/components/univer/UniverCanvasHost.svelte';
	import { createLiquidacionEngine, disposeEngine, type EngineContext } from '$lib/editor/univer/engine';
	import {
		moneda,
		TIPO_MOVIMIENTO_LABELS,
		viaticosFondoAPI,
		type ConsolidadoFondo
	} from '$lib/api/viaticos';
	import { filtrarConsolidadoDesdeRecarga } from '$lib/utils/filtrarConsolidadoFondo';
	import { descargarConsolidadoFondo } from '$lib/utils/pdfConsolidadoFondo';
	import { authStore } from '$lib/stores/auth';
	import { connectSocket, onSocketReconnect } from '$lib/socketClient';

	const ruta = '/dashboard/viaticos/consolidado/canvas';
	const fechaLocal = (d: Date) =>
		d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
	const hoy = new Date();
	const primerDia = fechaLocal(new Date(hoy.getFullYear(), hoy.getMonth(), 1));

	let desde = $state(page.url.searchParams.get('desde') || primerDia);
	let hasta = $state(page.url.searchParams.get('hasta') || fechaLocal(hoy));
	let empresa = $state(page.url.searchParams.get('empresa') || 'Transmeralda');
	let logo = $state(page.url.searchParams.get('logo') || '/assets/logo_transmeralda-264.webp');
	let recargaId = $state(page.url.searchParams.get('recarga') || '');
	let consolidado = $state<ConsolidadoFondo | null>(null);
	let cargando = $state(true);
	let descargando = $state(false);
	let errorCarga = $state('');
	let container: HTMLDivElement | null = $state(null);
	let engine: EngineContext | null = null;
	let mountToken = 0;
	let consultaId = 0;
	let refrescoSocket: ReturnType<typeof setTimeout> | null = null;
	let desconectarReconexion: (() => void) | null = null;
	let socket: ReturnType<typeof connectSocket> | null = null;

	const recargas = $derived(
		(consolidado?.movimientos.filter((m) => m.tipo === 'RECARGA') ?? []).slice().reverse()
	);
	const vista = $derived.by(() => {
		if (!consolidado || !recargaId) return consolidado;
		try {
			return filtrarConsolidadoDesdeRecarga(consolidado, recargaId);
		} catch {
			return consolidado;
		}
	});

	function fecha(ymd: string | undefined): string {
		if (!ymd) return 'Sin fecha';
		const [a, m, d] = ymd.slice(0, 10).split('-');
		return d + '/' + m + '/' + a;
	}

	function fechaHora(iso: string): string {
		return new Date(iso).toLocaleString('es-CO', {
			timeZone: 'America/Bogota',
			day: '2-digit',
			month: '2-digit',
			year: 'numeric',
			hour: '2-digit',
			minute: '2-digit',
			hour12: true
		});
	}

	function etiquetaPeriodo(c: ConsolidadoFondo): string {
		const meses = [
			'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
			'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
		];
		const [anio, mes, dia] = c.desde.split('-').map(Number);
		const [anioFin, mesFin, diaFin] = c.hasta.split('-').map(Number);
		const esMesCompleto =
			anio === anioFin &&
			mes === mesFin &&
			dia === 1 &&
			diaFin === new Date(anioFin, mesFin, 0).getDate();
		return esMesCompleto
			? meses[mes - 1][0].toUpperCase() + meses[mes - 1].slice(1) + ' de ' + anio
			: 'Periodo personalizado';
	}

	function construirLibro(c: ConsolidadoFondo): IWorkbookData {
		const columnas = [
			'FECHA MOVIMIENTO',
			'FECHA DE REGISTRO',
			'MOVIMIENTO',
			'DETALLE',
			'ENTRÓ',
			'SALIÓ',
			'SALDO ANTES',
			'SALDO DESPUÉS',
			'REGISTRADO POR',
			'OBSERVACIONES'
		];
		const cellData: Record<number, Record<number, ICellData>> = {};
		const rowData: Record<number, { h: number }> = {};
		const mergeData: Array<{
			startRow: number;
			endRow: number;
			startColumn: number;
			endColumn: number;
			rangeType: number;
		}> = [];
		const poner = (fila: number, columna: number, valor: string | number, s: IStyleData) => {
			(cellData[fila] ??= {})[columna] = { v: valor, s };
		};
		const unir = (fila: number, desdeCol: number, hastaCol: number) => {
			if (hastaCol > desdeCol) {
				mergeData.push({
					startRow: fila,
					endRow: fila,
					startColumn: desdeCol,
					endColumn: hastaCol,
					rangeType: 0
				});
			}
		};
		const base: IStyleData = { fs: 10, cl: { rgb: '#202b27' } };
		const banda: IStyleData = {
			...base,
			bg: { rgb: '#064f43' },
			cl: { rgb: '#ffffff' },
			fs: 14,
			bl: 1
		};
		const titulo: IStyleData = { ...banda, fs: 16 };
		const encabezado: IStyleData = {
			...base,
			bg: { rgb: '#075c4e' },
			cl: { rgb: '#ffffff' },
			bl: 1,
			ht: HorizontalAlign.CENTER
		};
		const labelResumen: IStyleData = {
			...base,
			bg: { rgb: '#e9f2ed' },
			bl: 1,
			vt: VerticalAlign.MIDDLE
		};
		const valorResumen: IStyleData = {
			...base,
			bg: { rgb: '#f7faf8' },
			bl: 1,
			ht: HorizontalAlign.RIGHT,
			vt: VerticalAlign.MIDDLE,
			n: { pattern: '\"$\"#,##0' }
		} as IStyleData;
		const normal: IStyleData = { ...base };
		const zebra: IStyleData = { ...base, bg: { rgb: '#f5f8f6' } };
		const cierre: IStyleData = { ...base, bg: { rgb: '#e5f2eb' }, bl: 1 };
		const money: IStyleData = { ...base, n: { pattern: '\"$\"#,##0' } } as IStyleData;
		const entrada: IStyleData = {
			...money,
			cl: { rgb: '#087653' },
			ht: HorizontalAlign.RIGHT
		};
		const salida: IStyleData = {
			...money,
			cl: { rgb: '#b42318' },
			ht: HorizontalAlign.RIGHT
		};

		rowData[0] = { h: 38 };
		rowData[3] = { h: 32 };
		poner(0, 0, 'CONSOLIDADO DE VIÁTICOS · ' + empresa.toUpperCase(), titulo);
		unir(0, 0, 9);
		poner(1, 0, 'Periodo', labelResumen);
		poner(1, 1, fecha(c.desde) + ' — ' + fecha(c.hasta), normal);
		unir(1, 1, 2);
		poner(1, 3, 'Movimientos', labelResumen);
		poner(1, 4, c.movimientos.length, { ...labelResumen, ht: HorizontalAlign.CENTER });
		poner(2, 0, 'Saldo final', labelResumen);
		poner(2, 1, c.saldo_final, valorResumen);
		unir(2, 1, 2);
		poner(3, 0, 'RESUMEN DEL PERIODO', banda);
		unir(3, 0, 9);

		const salidas = c.totales.anticipos + c.totales.gastos;
		const correcciones = c.totales.ajustes + c.totales.reversos;
		const resumen = [
			['Saldo inicial', c.saldo_inicial],
			['Saldo recibido', c.totales.recibido],
			['Anticipos entregados', c.totales.anticipos],
			['Gastos de empresa', c.totales.gastos],
			['Correcciones y reversos', correcciones],
			['Total que salió', salidas],
			['Saldo final', c.saldo_final],
			['Cortes cerrados', c.cierres.length]
		] as const;
		resumen.forEach(([etiqueta, valor], i) => {
			const grupo = i % 2;
			const fila = 4 + Math.floor(i / 2);
			const inicioEtiqueta = grupo === 0 ? 0 : 3;
			const finEtiqueta = grupo === 0 ? 1 : 4;
			const columnaValor = grupo === 0 ? 2 : 5;
			const finValor = grupo === 0 ? 2 : 5;
			poner(fila, inicioEtiqueta, etiqueta, labelResumen);
			poner(fila, columnaValor, valor, etiqueta === 'Cortes cerrados' ? normal : valorResumen);
			unir(fila, inicioEtiqueta, finEtiqueta);
			unir(fila, columnaValor, finValor);
		});

		const filaEncabezado = 8;
		rowData[filaEncabezado] = { h: 38 };
		columnas.forEach((label, col) =>
			poner(filaEncabezado, col, label, {
				...encabezado,
				tb: WrapStrategy.WRAP,
				vt: VerticalAlign.MIDDLE
			})
		);
		c.movimientos.forEach((movimiento, i) => {
			const fila = filaEncabezado + 1 + i;
			const s = movimiento.tipo === 'CIERRE' ? cierre : i % 2 ? zebra : normal;
			const detalle =
				movimiento.tipo === 'CIERRE'
					? 'Cierre de corte: quedaron ' + moneda(movimiento.saldo_despues) + ' que pasan al siguiente'
					: movimiento.detalle || '—';
			const lineasDetalle = Math.max(1, Math.ceil(detalle.length / 46));
			rowData[fila] = { h: Math.min(120, Math.max(28, lineasDetalle * 22)) };
			const valores: Array<string | number> = [
				fecha(movimiento.fecha_operacion ?? movimiento.fecha),
				fechaHora(movimiento.fecha),
				TIPO_MOVIMIENTO_LABELS[movimiento.tipo],
				detalle,
				movimiento.entra || '',
				movimiento.sale || '',
				movimiento.saldo_antes,
				movimiento.saldo_despues,
				movimiento.registrado_por || '—',
				movimiento.observaciones || ''
			];
			valores.forEach((valor, col) => {
				const estilo =
					col === 3
						? { ...s, tb: WrapStrategy.WRAP, vt: VerticalAlign.MIDDLE }
						: col === 4 && movimiento.entra
						? { ...s, ...entrada }
						: col === 5 && movimiento.sale
							? { ...s, ...salida }
							: [6, 7].includes(col)
								? { ...s, ...money, bl: col === 7 ? 1 : 0 }
								: s;
				poner(fila, col, valor, estilo);
			});
		});

		const anchos = [120, 160, 135, 340, 118, 118, 130, 135, 150, 220];
		const columnData: Record<number, { w: number }> = {};
		anchos.forEach((w, i) => (columnData[i] = { w }));
		const filasCierres = filaEncabezado + c.movimientos.length + 3;
		poner(filasCierres, 0, 'CORTES CERRADOS · ' + c.cierres.length, banda);
		unir(filasCierres, 0, 9);
		c.cierres.forEach((corte, i) => {
			const fila = filasCierres + 1 + i;
			poner(fila, 0, fecha(corte.fecha), labelResumen);
			poner(fila, 1, corte.observaciones || 'Cerró ' + (corte.por ?? 'sin usuario'), normal);
			poner(fila, 7, corte.restante, valorResumen);
			unir(fila, 1, 6);
			unir(fila, 7, 9);
		});

		const sheetId = 'movimientos';
		return {
			id: 'viaticos-consolidado-' + Date.now(),
			name: 'Consolidado',
			appVersion: '0.25.1',
			locale: LocaleType.ES_ES,
			styles: {},
			sheetOrder: [sheetId],
			sheets: {
				[sheetId]: {
					id: sheetId,
					name: 'Movimientos',
					tabColor: '#075c4e',
					hidden: BooleanNumber.FALSE,
					freeze: {
						startRow: filaEncabezado + 1,
						startColumn: 0,
						ySplit: filaEncabezado + 1,
						xSplit: 0
					},
					rowCount: Math.max(100, filasCierres + c.cierres.length + 5),
					columnCount: columnas.length,
					zoomRatio: 1,
					scrollTop: 0,
					scrollLeft: 0,
					defaultColumnWidth: 140,
					defaultRowHeight: 25,
					mergeData,
					cellData,
					rowData,
					columnData,
					rowHeader: { width: 48 },
					columnHeader: { height: 26 },
					showGridlines: BooleanNumber.TRUE,
					rightToLeft: BooleanNumber.FALSE
				}
			}
		};
	}

	function liberarEngine() {
		if (!engine || !container) return;
		disposeEngine(engine.univer, engine.fUniver, engine.unitId, container);
		engine = null;
	}

	async function montarHoja() {
		const token = ++mountToken;
		await tick();
		if (token !== mountToken || !container || !vista) return;
		liberarEngine();
		try {
			const siguiente = createLiquidacionEngine({
				container,
				workbookData: construirLibro(vista),
				readOnly: true,
				footer: { sheetBar: false, statisticBar: true, menus: true, zoomSlider: true },
				sheetPreferences: false
			});
			if (token !== mountToken) {
				disposeEngine(siguiente.univer, siguiente.fUniver, siguiente.unitId, container);
				return;
			}
			engine = siguiente;
		} catch (error) {
			console.error('[viaticos-consolidado-canvas] No se pudo montar la hoja', error);
			errorCarga = 'No se pudo dibujar la hoja del consolidado.';
			toast.error(errorCarga);
		}
	}

	function guardarUrl() {
		const params = new URLSearchParams({ desde, hasta, empresa, logo });
		if (recargaId) params.set('recarga', recargaId);
		void goto(ruta + '?' + params.toString(), { replaceState: true, noScroll: true, keepFocus: true });
	}

	async function consultar() {
		if (!desde || !hasta || hasta < desde) {
			toast.error('Revisa el rango de fechas del consolidado.');
			return;
		}
		const actual = ++consultaId;
		cargando = true;
		errorCarga = '';
		try {
			const resultado = await viaticosFondoAPI.consolidado({ desde, hasta });
			if (actual !== consultaId) return;
			consolidado = resultado;
			if (!resultado.movimientos.some((m) => m.id === recargaId && m.tipo === 'RECARGA')) {
				recargaId = '';
			}
			guardarUrl();
			await montarHoja();
		} catch (error) {
			if (actual !== consultaId) return;
			errorCarga = error instanceof Error ? error.message : 'No se pudo cargar el consolidado.';
			toast.error(errorCarga);
		} finally {
			if (actual === consultaId) cargando = false;
		}
	}

	function programarConsultaSocket() {
		if (refrescoSocket) clearTimeout(refrescoSocket);
		refrescoSocket = setTimeout(() => {
			refrescoSocket = null;
			void consultar();
		}, 350);
	}

	async function cambiarRecarga(valor: string) {
		recargaId = valor;
		guardarUrl();
		await montarHoja();
	}

	async function exportarPdf() {
		if (!vista || descargando) return;
		descargando = true;
		try {
			const nombre = await descargarConsolidadoFondo(vista, {
				empresa,
				logo,
				generadoPor: get(authStore).user?.nombre ?? null,
				filtradoPorFecha: Boolean(recargaId),
				etiquetaPeriodo: recargaId ? 'Desde el saldo recibido seleccionado' : etiquetaPeriodo(vista)
			});
			toast.success('Consolidado descargado: ' + nombre);
		} catch (error) {
			toast.error(error instanceof Error ? error.message : 'No se pudo generar el consolidado.');
		} finally {
			descargando = false;
		}
	}

	onMount(() => {
		void consultar();
		socket = connectSocket();
		socket.on('viaticos:consolidado:invalidado', programarConsultaSocket);
		desconectarReconexion = onSocketReconnect(programarConsultaSocket);
	});
	onDestroy(() => {
		mountToken++;
		consultaId++;
		if (refrescoSocket) clearTimeout(refrescoSocket);
		socket?.off('viaticos:consolidado:invalidado', programarConsultaSocket);
		desconectarReconexion?.();
		liberarEngine();
	});
</script>

<svelte:head>
	<title>Consolidado de viáticos · {empresa}</title>
</svelte:head>

<UniverToolbar
	title="Consolidado de viáticos"
	subtitle={vista
		? fecha(vista.desde) + ' — ' + fecha(vista.hasta) + ' · ' + vista.movimientos.length + ' movimientos'
		: 'Selecciona el periodo de movimientos del fondo'}
	onBack={() => goto('/dashboard/viaticos?vista=resumen')}
	backLabel="Viáticos"
>
	{#snippet actions()}
		<label class="periodo-control">
			<span>Desde</span>
			<input type="date" bind:value={desde} max={hasta} aria-label="Fecha inicial del consolidado" />
		</label>
		<label class="periodo-control">
			<span>Hasta</span>
			<input type="date" bind:value={hasta} min={desde} aria-label="Fecha final del consolidado" />
		</label>
		<select
			class="recarga-control"
			value={recargaId}
			onchange={(event) => void cambiarRecarga(event.currentTarget.value)}
			aria-label="Filtrar movimientos desde un saldo recibido"
		>
			<option value="">Todo el periodo</option>
			{#each recargas as recarga (recarga.id)}
				<option value={recarga.id}>Desde saldo recibido · {fecha(recarga.fecha_operacion)} · {moneda(recarga.entra)}</option>
			{/each}
		</select>
		<button class="univer-btn univer-btn-blue" onclick={consultar} disabled={cargando || descargando} title="Consultar el periodo seleccionado">
			<RefreshCw size={15} />
			Consultar
		</button>
		<button class="univer-btn univer-btn-green" onclick={exportarPdf} disabled={!vista || cargando || descargando} title="Descargar este consolidado en PDF">
			<FileDown size={15} />
			{descargando ? 'Preparando…' : 'Descargar PDF'}
		</button>
	{/snippet}
</UniverToolbar>

<main class="consolidado-body">
	<UniverCanvasHost
		bind:container
		loading={cargando}
		error={errorCarga}
		loadingLabel="Preparando los movimientos del periodo…"
		onRetry={consultar}
		errorLabel="Consultar de nuevo"
	/>
</main>

<style>
	.consolidado-body {
		flex: 1 1 auto;
		min-height: 0;
		display: flex;
		overflow: hidden;
		background: #f7faf8;
	}
	.periodo-control {
		display: grid;
		gap: 2px;
		color: rgba(255, 255, 255, 0.72);
		font-size: 9px;
		font-weight: 750;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}
	.periodo-control input,
	.recarga-control {
		min-height: 34px;
		padding: 0 9px;
		border: 1px solid rgba(255, 255, 255, 0.25);
		border-radius: 9px;
		background: rgba(255, 255, 255, 0.1);
		color: #fff;
		font: inherit;
		font-size: 12px;
	}
	.periodo-control input { color-scheme: dark; }
	.recarga-control { max-width: 300px; }
	.recarga-control option { color: #202b27; background: #fff; }
	@media (max-width: 720px) {
		.periodo-control { min-width: calc(50% - 5px); }
		.recarga-control { width: 100%; max-width: none; }
	}
</style>
