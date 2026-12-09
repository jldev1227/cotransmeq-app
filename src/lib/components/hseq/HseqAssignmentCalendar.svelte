<script lang="ts">
	import { CalendarDays, ChevronLeft, ChevronRight, Download } from 'lucide-svelte';

	type Props = {
		asignaciones?: any[];
		requisitos?: any[];
		vigencia: number;
		sedeFiltro?: string;
	};

	let { asignaciones = [], requisitos = [], vigencia, sedeFiltro = '' }: Props = $props();
	let mesVista = $state(new Date().getMonth() + 1);
	let fechaSeleccionada = $state('');

	const nombresMes = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
	const diasSemana = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
	const frecuenciaLabel = (value: string) => ({ UNICA: 'Única vez', DIARIA: 'Diaria', SEMANAL: 'Semanal', QUINCENAL: 'Quincenal', MENSUAL: 'Una vez al mes', BIMESTRAL: 'Bimestral', TRIMESTRAL: 'Trimestral', SEMESTRAL: 'Semestral', ANUAL: 'Anual' } as Record<string, string>)[value] ?? value;
	const fechaIso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
	const soloFecha = (value: unknown) => value ? String(value).slice(0, 10) : '';
	const nombreEstado = (value: string) => ({ PENDIENTE: 'Pendiente', SOLICITADA: 'En carga', RECIBIDA: 'Entregada', POR_REVISAR: 'Por revisar', APROBADA: 'Aprobada', REQUIERE_AJUSTE: 'Requiere ajuste', NO_APLICA: 'No aplica' } as Record<string, string>)[value] ?? value?.replaceAll('_', ' ') ?? 'Pendiente';
	const claseEstado = (value: string) => (value || 'PENDIENTE').toLowerCase().replaceAll('_', '-');

	function evidenciasEsperadas(asignacion: any) {
		const links = asignacion.requisitos?.length
			? asignacion.requisitos
			: asignacion.requisito_id ? [{ requisito_id: asignacion.requisito_id }] : [];
		const rows = links.flatMap((link: any) => {
			const seleccionadas = (link.items ?? []).map((selection: any) => selection.item).filter(Boolean);
			const requisito = requisitos.find((item: any) => item.id === link.requisito_id);
			return seleccionadas.length ? seleccionadas : requisito?.items ?? [];
		});
		const unique = new Map<string, any>();
		for (const item of rows) unique.set(String(item.id ?? item.nombre), item);
		return [...unique.values()];
	}

	const eventos = $derived.by(() => {
		const agrupados = new Map<string, any>();
		for (const asignacion of asignaciones) {
			const destinatarios = (asignacion.destinatarios ?? []).filter((recipient: any) => !recipient.retirado_at && (!sedeFiltro || recipient.sede_id === sedeFiltro));
			for (const destinatario of destinatarios) {
				for (const periodo of destinatario.periodos ?? destinatario.seguimientos ?? []) {
					if (periodo.vigencia !== vigencia || periodo.archivado_at) continue;
					const fecha = soloFecha(periodo.periodo_hasta || asignacion.fecha_limite || periodo.periodo_desde);
					if (!fecha) continue;
					const key = `${asignacion.id}:${periodo.periodo_numero}:${fecha}`;
					if (!agrupados.has(key)) agrupados.set(key, {
						id: key,
						asignacion,
						fecha,
						periodo_nombre: periodo.periodo_nombre || fecha,
						frecuencia: asignacion.frecuencia,
						destinatarios: [],
					});
					agrupados.get(key).destinatarios.push({
						id: destinatario.id,
						nombre: destinatario.nombre ?? destinatario.destinatario_nombre ?? 'Personal asignado',
						sede: destinatario.sede?.nombre ?? destinatario.sede_nombre ?? '',
						periodo,
					});
				}
			}
		}
		return [...agrupados.values()].map((event: any) => {
			const proyectados = event.destinatarios.filter((item: any) => item.periodo.estado !== 'NO_APLICA').length;
			const entregados = event.destinatarios.filter((item: any) => Boolean(item.periodo.evidencia_id) && (item.periodo.evidencia?.archivos?.length ?? 0) > 0 && ['RECIBIDA', 'POR_REVISAR', 'APROBADA', 'REQUIERE_AJUSTE'].includes(item.periodo.estado)).length;
			return {
				...event,
				proyectados,
				entregados,
				pendientes: Math.max(0, proyectados - entregados),
				aprobados: event.destinatarios.filter((item: any) => item.periodo.estado === 'APROBADA').length,
				evidencias: evidenciasEsperadas(event.asignacion),
			};
		}).sort((a, b) => a.fecha.localeCompare(b.fecha) || a.asignacion.actividad.localeCompare(b.asignacion.actividad, 'es'));
	});

	const prefijoMes = $derived(`${vigencia}-${String(mesVista).padStart(2, '0')}-`);
	const eventosDelMes = $derived(eventos.filter((item: any) => item.fecha.startsWith(prefijoMes)));
	const eventosPorFecha = $derived.by(() => {
		const map = new Map<string, any[]>();
		for (const item of eventosDelMes) map.set(item.fecha, [...(map.get(item.fecha) ?? []), item]);
		return map;
	});
	const celdas = $derived.by(() => {
		const primero = new Date(vigencia, mesVista - 1, 1);
		const desfase = (primero.getDay() + 6) % 7;
		const dias = new Date(vigencia, mesVista, 0).getDate();
		const total = Math.ceil((desfase + dias) / 7) * 7;
		return Array.from({ length: total }, (_, index) => {
			const fecha = new Date(vigencia, mesVista - 1, 1 - desfase + index);
			return { fecha, clave: fechaIso(fecha), delMes: fecha.getMonth() === mesVista - 1 };
		});
	});
	const eventosSeleccionados = $derived(fechaSeleccionada ? eventosPorFecha.get(fechaSeleccionada) ?? [] : []);
	const resumenMes = $derived(eventosDelMes.reduce((total, item: any) => ({
		periodos: total.periodos + 1,
		proyectados: total.proyectados + item.proyectados,
		entregados: total.entregados + item.entregados,
		aprobados: total.aprobados + item.aprobados,
	}), { periodos: 0, proyectados: 0, entregados: 0, aprobados: 0 }));

	$effect(() => {
		if (!fechaSeleccionada.startsWith(prefijoMes)) {
			fechaSeleccionada = eventosDelMes[0]?.fecha ?? `${prefijoMes}01`;
		}
	});

	function cambiarMes(delta: number) {
		mesVista = Math.min(12, Math.max(1, mesVista + delta));
	}

	function descargarCsv() {
		const rows = [
			['Fecha límite', 'Periodo', 'Frecuencia', 'Código', 'Actividad', 'Evidencia solicitada', 'Proyectados', 'Entregados', 'Aprobados'],
			...eventos.map((item: any) => [item.fecha, item.periodo_nombre, frecuenciaLabel(item.frecuencia), item.asignacion.codigo, item.asignacion.actividad, item.evidencias.map((e: any) => e.nombre).join(' | ') || item.asignacion.documento, item.proyectados, item.entregados, item.aprobados]),
		];
		const csv = rows.map((row) => row.map((value) => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\n');
		const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
		const link = document.createElement('a'); link.href = url; link.download = `cronograma-asignaciones-${vigencia}.csv`; link.click(); URL.revokeObjectURL(url);
	}

	function fechaLarga(value: string) {
		return new Date(`${value}T00:00:00`).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
	}
</script>

<section class="assignment-calendar" aria-label="Cronograma de asignaciones HSEQ">
	<header class="calendar-toolbar">
		<div><p class="eyebrow"><CalendarDays size={14} /> PERIODOS ASIGNADOS · {vigencia}</p><h3>Entregas por frecuencia</h3><p>Consulta cada evidencia esperada, su fecha de cierre y el avance de los destinatarios.</p></div>
		<div class="calendar-controls"><button class="button secondary" disabled={mesVista <= 1} aria-label="Mes anterior" onclick={() => cambiarMes(-1)}><ChevronLeft size={16} /></button><strong>{nombresMes[mesVista - 1]} {vigencia}</strong><button class="button secondary" disabled={mesVista >= 12} aria-label="Mes siguiente" onclick={() => cambiarMes(1)}><ChevronRight size={16} /></button><button class="button secondary" onclick={descargarCsv}><Download size={15} /> Exportar (.csv)</button></div>
	</header>

	<div class="calendar-kpis"><article><span>Periodos del mes</span><strong>{resumenMes.periodos}</strong></article><article><span>Entregas proyectadas</span><strong>{resumenMes.proyectados}</strong></article><article><span>Entregadas</span><strong>{resumenMes.entregados}</strong></article><article><span>Aprobadas</span><strong>{resumenMes.aprobados}</strong></article></div>

	<div class="calendar-weekdays" aria-hidden="true">{#each diasSemana as day}<span>{day}</span>{/each}</div>
	<div class="calendar-grid" role="grid" aria-label={`Asignaciones de ${nombresMes[mesVista - 1]} ${vigencia}`}>
		{#each celdas as cell (cell.clave)}
			{@const entries = eventosPorFecha.get(cell.clave) ?? []}
			<button type="button" class="calendar-cell" class:is-outside={!cell.delMes} class:is-selected={fechaSeleccionada === cell.clave} disabled={!cell.delMes} aria-label={`${fechaLarga(cell.clave)} · ${entries.length} periodos`} onclick={() => fechaSeleccionada = cell.clave}>
				<span class="calendar-day-number">{cell.fecha.getDate()}</span>
				{#if cell.delMes && entries.length}<span class="calendar-day-count">{entries.length}</span>{/if}
				{#if cell.delMes}<span class="calendar-cell-events">{#each entries.slice(0, 2) as event (event.id)}<span title={`${event.asignacion.actividad} · ${event.entregados}/${event.proyectados} entregadas`}><b>{event.asignacion.documento || event.asignacion.actividad}</b><small>{event.entregados}/{event.proyectados}</small></span>{/each}{#if entries.length > 2}<small class="calendar-more">+{entries.length - 2} más</small>{/if}</span>{/if}
			</button>
		{/each}
	</div>

	<section class="calendar-day-detail"><header><div><p class="eyebrow">DETALLE DEL DÍA</p><h3>{fechaSeleccionada ? fechaLarga(fechaSeleccionada) : 'Selecciona una fecha'}</h3></div><span>{eventosSeleccionados.length} periodo(s)</span></header>
		{#if eventosSeleccionados.length}
			<div class="calendar-assignment-list">{#each eventosSeleccionados as event (event.id)}
				<article class="calendar-assignment-card"><header><div><span class="assignment-code">{event.asignacion.codigo}</span><h4>{event.asignacion.actividad}</h4><p>{event.asignacion.documento}</p></div><span class="frequency-badge">{frecuenciaLabel(event.frecuencia)}</span></header>
					<div class="period-summary"><strong>{event.periodo_nombre}</strong><span>{event.entregados} de {event.proyectados} entregadas</span><span>{event.aprobados} aprobadas</span></div>
					<div class="progress-track"><i style={`width:${event.proyectados ? Math.round(event.entregados * 100 / event.proyectados) : 0}%`}></i></div>
					<div class="expected-evidence"><strong>Evidencias esperadas</strong>{#if event.evidencias.length}<ul>{#each event.evidencias as evidence (`${evidence.id ?? evidence.nombre}`)}<li>{evidence.nombre}</li>{/each}</ul>{:else}<p>{event.asignacion.documento || 'El requisito no tiene evidencias detalladas.'}</p>{/if}</div>
					<details class="calendar-recipients"><summary>Destinatarios y estado · {event.destinatarios.length}</summary><div>{#each event.destinatarios as recipient (`${recipient.id}:${recipient.periodo.id}`)}<article><span><strong>{recipient.nombre}</strong><small>{recipient.sede || 'Sin sede'} · {recipient.periodo.evidencia?.archivos?.length ?? 0} archivo(s)</small></span><span class={`recipient-status status-${claseEstado(recipient.periodo.estado)}`}>{nombreEstado(recipient.periodo.estado)}</span>{#if recipient.periodo.evidencia?.archivos?.length}<ul>{#each recipient.periodo.evidencia.archivos as file (file.id)}<li>{file.nombre_archivo}</li>{/each}</ul>{/if}</article>{/each}</div></details>
				</article>
			{/each}</div>
		{:else}<p class="calendar-empty">No hay entregas asignadas con fecha de cierre este día.</p>{/if}
	</section>
</section>

<style>
	.assignment-calendar { display:grid; gap:1rem; }
	.calendar-toolbar { display:flex; align-items:flex-end; justify-content:space-between; gap:1rem; }
	.calendar-toolbar .eyebrow { display:flex; align-items:center; gap:.35rem; margin:0 0 .35rem; color:var(--brand); font-size:.65rem; font-weight:800; letter-spacing:.08em; }
	.calendar-toolbar h3,.calendar-day-detail h3 { margin:0; color:var(--ink); font-size:1.05rem; }
	.calendar-toolbar p:not(.eyebrow) { margin:.2rem 0 0; color:var(--muted); font-size:.72rem; }
	.calendar-controls { display:flex; align-items:center; gap:.4rem; flex-wrap:wrap; }
	.calendar-controls > strong { min-width:8rem; color:var(--ink); text-align:center; font-size:.8rem; }
	.calendar-controls button { display:inline-flex; align-items:center; justify-content:center; gap:.35rem; min-height:2.1rem; padding:.42rem .65rem; border:1px solid var(--line); border-radius:8px; background:#fff; color:var(--brand); font:inherit; font-size:.68rem; font-weight:700; cursor:pointer; }
	.calendar-controls button:hover:not(:disabled) { background:var(--wash); border-color:var(--brand); }
	.calendar-controls button:disabled { opacity:.45; cursor:not-allowed; }
	.calendar-kpis { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:.55rem; }
	.calendar-kpis article { display:grid; gap:.18rem; padding:.55rem .7rem; border:1px solid var(--line); border-radius:10px; background:#fff; }
	.calendar-kpis span { color:var(--muted); font-size:.65rem; }
	.calendar-kpis strong { color:var(--brand); font-size:1rem; }
	.calendar-weekdays,.calendar-grid { display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); }
	.calendar-weekdays { gap:.35rem; }
	.calendar-weekdays span { padding:.3rem; color:var(--muted); text-align:center; font-size:.65rem; font-weight:750; }
	.calendar-grid { gap:.35rem; }
	.calendar-cell { display:flex; flex-direction:column; align-items:stretch; gap:.25rem; min-width:0; min-height:6.3rem; padding:.4rem; border:1px solid var(--line); border-radius:9px; background:#fff; color:var(--ink); text-align:left; cursor:pointer; }
	.calendar-cell:hover:not(:disabled) { border-color:color-mix(in srgb,var(--brand) 45%,var(--line)); background:var(--wash); }
	.calendar-cell.is-selected { border-color:var(--brand); box-shadow:inset 0 0 0 1px var(--brand); background:color-mix(in srgb,var(--brand) 5%,#fff); }
	.calendar-cell.is-outside { border-color:transparent; background:transparent; cursor:default; }
	.calendar-cell:disabled { opacity:.35; }
	.calendar-day-number { display:grid; place-items:center; width:1.45rem; height:1.45rem; border-radius:50%; font-size:.7rem; font-weight:750; }
	.calendar-cell.is-selected .calendar-day-number { color:#fff; background:var(--brand); }
	.calendar-day-count { align-self:flex-start; padding:.08rem .32rem; border-radius:99px; color:var(--brand); background:var(--brand-soft); font-size:.56rem; font-weight:800; }
	.calendar-cell-events { display:grid; gap:.2rem; min-width:0; }
	.calendar-cell-events > span { display:grid; grid-template-columns:minmax(0,1fr) auto; align-items:center; gap:.2rem; min-width:0; padding:.18rem .25rem; border-radius:5px; background:var(--wash); }
	.calendar-cell-events b { overflow:hidden; color:var(--ink); font-size:.54rem; text-overflow:ellipsis; white-space:nowrap; }
	.calendar-cell-events small,.calendar-more { color:var(--muted); font-size:.52rem; }
	.calendar-more { padding-left:.2rem; }
	.calendar-day-detail { display:grid; gap:.65rem; padding:.85rem; border:1px solid var(--line); border-radius:12px; background:#fff; }
	.calendar-day-detail > header { display:flex; align-items:center; justify-content:space-between; gap:.6rem; padding-bottom:.5rem; border-bottom:1px solid var(--line); }
	.calendar-day-detail > header .eyebrow { margin:0 0 .2rem; color:var(--muted); font-size:.6rem; font-weight:800; letter-spacing:.07em; }
	.calendar-day-detail > header > span { padding:.25rem .5rem; border-radius:99px; color:var(--brand); background:var(--brand-soft); font-size:.62rem; font-weight:750; }
	.calendar-assignment-list { display:grid; gap:.5rem; }
	.calendar-assignment-card { display:grid; gap:.45rem; padding:.65rem .75rem; border:1px solid var(--line); border-radius:10px; background:#fff; }
	.calendar-assignment-card > header { display:flex; justify-content:space-between; gap:.7rem; }
	.calendar-assignment-card > header > div { min-width:0; }
	.assignment-code { color:var(--brand); font-size:.58rem; font-weight:800; letter-spacing:.05em; }
	.calendar-assignment-card h4 { margin:.12rem 0; color:var(--ink); font-size:.78rem; }
	.calendar-assignment-card header p { margin:0; color:var(--muted); font-size:.67rem; }
	.frequency-badge { align-self:flex-start; padding:.25rem .45rem; border-radius:99px; background:var(--wash); color:var(--brand); font-size:.58rem; font-weight:750; white-space:nowrap; }
	.period-summary { display:flex; flex-wrap:wrap; gap:.35rem .75rem; color:var(--muted); font-size:.63rem; }
	.period-summary strong { color:var(--ink); }
	.progress-track { height:5px; overflow:hidden; border-radius:99px; background:var(--wash); }
	.progress-track i { display:block; height:100%; border-radius:inherit; background:var(--brand); }
	.expected-evidence { display:grid; gap:.15rem; }
	.expected-evidence > strong { color:var(--muted); font-size:.61rem; text-transform:uppercase; letter-spacing:.04em; }
	.expected-evidence ul,.calendar-recipients ul { margin:0; padding-left:1.05rem; color:var(--ink); font-size:.65rem; }
	.expected-evidence p { margin:0; color:var(--ink); font-size:.66rem; }
	.calendar-recipients { border-top:1px solid var(--line); padding-top:.35rem; }
	.calendar-recipients > summary { color:var(--brand); font-size:.64rem; font-weight:750; cursor:pointer; }
	.calendar-recipients > div { display:grid; gap:.25rem; max-height:15rem; overflow:auto; padding-top:.35rem; }
	.calendar-recipients article { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:.15rem .5rem; padding:.3rem .4rem; border-radius:7px; background:var(--wash); }
	.calendar-recipients article > span:first-child { display:grid; min-width:0; }
	.calendar-recipients article strong { overflow:hidden; color:var(--ink); font-size:.63rem; text-overflow:ellipsis; white-space:nowrap; }
	.calendar-recipients article small { color:var(--muted); font-size:.56rem; }
	.calendar-recipients article ul { grid-column:1/-1; color:var(--muted); font-size:.59rem; }
	.recipient-status { align-self:center; padding:.18rem .35rem; border-radius:99px; background:#eef2ef; color:#56665f; font-size:.55rem; font-weight:750; white-space:nowrap; }
	.status-recibida,.status-por-revisar { color:#8a5b0a; background:#fff4d6; }
	.status-aprobada { color:#176346; background:#e5f5eb; }
	.status-requiere-ajuste { color:#a33b32; background:#fdebea; }
	.calendar-empty { margin:0; padding:1rem; color:var(--muted); text-align:center; font-size:.72rem; }
	@media(max-width:760px) { .calendar-toolbar { align-items:flex-start; flex-direction:column; }.calendar-kpis { grid-template-columns:repeat(2,minmax(0,1fr)); }.calendar-cell { min-height:4.2rem; padding:.25rem; }.calendar-cell-events b { max-width:100%; }.calendar-cell-events small { display:none; } }
	@media(max-width:520px) { .calendar-grid,.calendar-weekdays { gap:.15rem; }.calendar-cell { min-height:3.4rem; border-radius:6px; }.calendar-cell-events > span { grid-template-columns:1fr; }.calendar-cell-events b { font-size:.48rem; }.calendar-controls { width:100%; }.calendar-controls > strong { flex:1; } }
</style>
