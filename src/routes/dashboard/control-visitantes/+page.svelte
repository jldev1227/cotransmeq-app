<script lang="ts">
	import { onMount, tick } from 'svelte';
	import QRCode from 'qrcode';
	import { fetchConSesion } from '$lib/api/fetchConSesion';
	import { mascota } from '$lib/mascot';

	type Registro = {
		id: string;
		created_at: string;
		nombre: string;
		documento: string;
		empresa: string;
		rh: string;
		eps: string;
		arl: string;
		alergias: string;
		cirugia_o_gripa: boolean;
		gestion: string;
		pertenencias: string;
		funcionario_visitado: string | null;
		contacto_emergencia: string;
		telefono_emergencia: string;
		autorizacion_datos: boolean;
	};
	let registros = $state<Registro[]>([]);
	let total = $state(0);
	let pagina = $state(1);
	let busqueda = $state('');
	let cargando = $state(true);
	let error = $state('');
	let seleccionado = $state<Registro | null>(null);
	let qrCanvas: HTMLCanvasElement;
	let urlPublica = $state('');
	let qrListo = $state(false);

	async function cargar() {
		cargando = true;
		error = '';
		try {
			const params = new URLSearchParams({ pagina: String(pagina), limite: '25' });
			if (busqueda.trim()) params.set('q', busqueda.trim());
			const response = await fetchConSesion(`/api/control-visitantes?${params}`);
			if (!response.ok) throw new Error('No fue posible consultar los registros.');
			const data = await response.json();
			registros = data.registros;
			total = data.total;
		} catch (e) {
			error = e instanceof Error ? e.message : 'Error al consultar registros.';
		} finally {
			cargando = false;
		}
	}

	async function generarQR() {
		await tick();
		if (!qrCanvas || !urlPublica) return;
		qrListo = false;
		try {
			await QRCode.toCanvas(qrCanvas, urlPublica, {
				width: 960,
				margin: 4,
				errorCorrectionLevel: 'H',
				color: { dark: '#073d34', light: '#ffffff' }
			});
			const ctx = qrCanvas.getContext('2d');
			if (!ctx) return;
			const img = new Image();
			img.src = mascota('bienvenida').src;
			await img.decode();
			const center = qrCanvas.width / 2;
			/// El nivel H permite reservar una zona pequeña para la mascota sin perder lectura.
			ctx.fillStyle = '#ffffff';
			ctx.beginPath();
			ctx.arc(center, center, 85, 0, Math.PI * 2);
			ctx.fill();
			ctx.drawImage(img, center - 65, center - 65, 130, 130);
			qrListo = true;
		} catch {
			error = 'No se pudo generar el QR.';
		}
	}

	function descargarQR() {
		if (!qrListo) return;
		const link = document.createElement('a');
		link.href = qrCanvas.toDataURL('image/png');
		link.download = 'control-visitantes-cotransmeq-qr.png';
		link.click();
	}

	onMount(() => {
		urlPublica = `${window.location.origin}/public/control-visitantes`;
		void generarQR();
		void cargar();
	});
</script>

<svelte:head><title>Control de visitantes</title></svelte:head>
<div class="pagina">
	<header class="page-card page-header">
		<div class="page-header-texto">
			<span class="eyebrow">Administración · Ingreso</span>
			<h1 class="pn-titulo">Control de visitantes</h1>
			<p class="pn-desc">Consulta las respuestas y descarga el QR para tus afiches y avisos.</p>
		</div>
	</header>
	<section class="page-card qr-panel">
		<div>
			<h2>QR de ingreso · Cotransmeq</h2>
			<p>
				El enlace usa el dominio de esta plataforma. Descarga el PNG y úsalo en tus imprimibles.
			</p>
			<a href={urlPublica} target="_blank" rel="noopener noreferrer">{urlPublica}</a>
			<div class="acciones">
				<button class="btn-primary" onclick={descargarQR} disabled={!qrListo}>Descargar QR PNG</button>
			</div>
		</div>
		<div class="qr-preview">
			<canvas
				class="qr-code"
				bind:this={qrCanvas}
				aria-label="Código QR de control de visitantes"
				width="960"
				height="960"
				style="width: 184px !important; height: 184px !important;"
			></canvas>
		</div>
	</section>
	<section class="page-card listado">
		<div class="listado-cabeza">
			<div>
				<h2>Registros diligenciados</h2>
				<p>{total} registros</p>
			</div>
			<form
				onsubmit={(e) => {
					e.preventDefault();
					pagina = 1;
					void cargar();
				}}
			>
				<input
					bind:value={busqueda}
					placeholder="Nombre, documento o empresa"
					aria-label="Buscar visitantes"
				/><button class="btn-primary" type="submit">Buscar</button>
			</form>
		</div>
		{#if error}<p class="error" role="alert">{error}</p>{/if}
		{#if cargando}<p>Cargando registros…</p>{:else if registros.length === 0}<p>
				No hay registros para esta búsqueda.
			</p>{:else}
			<div class="tabla">
				<table>
					<thead
						><tr
							><th>Fecha</th><th>Visitante</th><th>Documento</th><th>Empresa</th><th>Gestión</th><th
							></th></tr
						></thead
					><tbody
						>{#each registros as r (r.id)}<tr
								><td>{new Date(r.created_at).toLocaleString('es-CO')}</td><td>{r.nombre}</td><td
									>{r.documento}</td
								><td>{r.empresa}</td><td>{r.gestion}</td><td
									><button class="link" onclick={() => (seleccionado = r)}>Ver respuesta</button
									></td
								></tr
							>{/each}</tbody
					>
				</table>
			</div>
			<div class="paginacion">
				<button
					disabled={pagina <= 1}
					onclick={() => {
						pagina--;
						void cargar();
					}}>Anterior</button
				><span>Página {pagina} de {Math.max(1, Math.ceil(total / 25))}</span><button
					disabled={pagina * 25 >= total}
					onclick={() => {
						pagina++;
						void cargar();
					}}>Siguiente</button
				>
			</div>{/if}
	</section>
	{#if seleccionado}<div class="overlay">
			<button class="backdrop" aria-label="Cerrar detalle" onclick={() => (seleccionado = null)}
			></button>
			<section class="detalle" role="dialog" aria-modal="true" aria-label="Respuesta de visitante">
				<div class="detalle-cabeza">
					<h2>{seleccionado.nombre}</h2>
					<button onclick={() => (seleccionado = null)} aria-label="Cerrar">✕</button>
				</div>
				<dl>
					<dt>Fecha</dt>
					<dd>{new Date(seleccionado.created_at).toLocaleString('es-CO')}</dd>
					<dt>Documento</dt>
					<dd>{seleccionado.documento}</dd>
					<dt>Empresa</dt>
					<dd>{seleccionado.empresa}</dd>
					<dt>RH</dt>
					<dd>{seleccionado.rh}</dd>
					<dt>EPS</dt>
					<dd>{seleccionado.eps}</dd>
					<dt>ARL</dt>
					<dd>{seleccionado.arl}</dd>
					<dt>Alergias</dt>
					<dd>{seleccionado.alergias}</dd>
					<dt>Cirugía reciente o gripa</dt>
					<dd>{seleccionado.cirugia_o_gripa ? 'Sí' : 'No'}</dd>
					<dt>Gestión</dt>
					<dd>{seleccionado.gestion}</dd>
					<dt>Pertenencias</dt>
					<dd>{seleccionado.pertenencias}</dd>
					<dt>Funcionario visitado</dt>
					<dd>{seleccionado.funcionario_visitado || 'No aplica'}</dd>
					<dt>Contacto de emergencia</dt>
					<dd>{seleccionado.contacto_emergencia}</dd>
					<dt>Teléfono de emergencia</dt>
					<dd>{seleccionado.telefono_emergencia}</dd>
					<dt>Autorización de datos</dt>
					<dd>{seleccionado.autorizacion_datos ? 'Sí' : 'No'}</dd>
				</dl>
			</section>
		</div>{/if}
</div>

<style>
	.pagina {
		display: flex;
		min-height: 100%;
		flex-direction: column;
		gap: 1rem;
		padding: 1.5rem;
		color: var(--text-primary, #0f172a);
	}
	header.page-header {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		margin: 0;
		padding: 1.25rem 1.5rem;
	}
	.eyebrow {
		display: inline-block;
		margin-bottom: .25rem;
		color: var(--au-primary-strong, var(--text-muted));
		background: transparent;
		padding: 0;
		font-size: .72rem;
		font-weight: 700;
		letter-spacing: .08em;
		text-transform: uppercase;
	}
	h1.pn-titulo {
		margin: 0;
		color: var(--text-primary);
		font-family: var(--font-display);
		font-size: 1.7rem;
		font-weight: 800;
		letter-spacing: -.025em;
		line-height: 1.15;
	}
	.pn-desc {
		margin: 0;
		color: var(--text-muted);
		font-size: .85rem;
	}
	h2 {
		margin: 0 0 .4rem;
		color: var(--text-primary);
		font-family: var(--font-display);
		font-size: 1.1rem;
		font-weight: 750;
	}
	p {
		margin: .25rem 0 .75rem;
		color: var(--text-muted);
		font-size: .85rem;
		line-height: 1.5;
	}
	.qr-panel,
	.listado {
		margin: 0;
		padding: 1.25rem 1.5rem;
	}
	.qr-panel {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 1.5rem;
	}
	.qr-panel > div:first-child {
		min-width: 0;
	}
	.qr-panel a {
		overflow-wrap: anywhere;
		color: var(--bg-charcoal-deep, var(--text-secondary));
		font-size: .875rem;
	}
	.qr-preview {
		display: grid;
		width: 208px;
		height: 208px;
		place-items: center;
		padding: 12px;
		border: 1px solid var(--border-subtle);
		border-radius: 16px;
		background: var(--bg-base);
	}
	:global(.qr-preview canvas) {
		display: block;
		width: 184px !important;
		height: 184px !important;
		max-width: 100% !important;
		max-height: 100% !important;
	}
	.acciones {
		margin-top: 1rem;
	}
	button {
		min-height: 42px;
		border: 1px solid var(--border-default);
		border-radius: 12px;
		background: var(--bg-surface);
		color: var(--text-secondary);
		padding: .55rem .9rem;
		font: inherit;
		font-size: .84rem;
		font-weight: 700;
		cursor: pointer;
		transition: background .15s var(--ease-apple), border-color .15s var(--ease-apple);
	}
	.acciones .btn-primary,
	.listado-cabeza form .btn-primary {
		border: 0;
		background: var(--accion);
		color: white;
	}
	button:disabled {
		opacity: .5;
		cursor: not-allowed;
	}
	.listado-cabeza {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		margin-bottom: .75rem;
	}
	.listado-cabeza h2,
	.listado-cabeza p {
		margin: 0;
	}
	.listado-cabeza form {
		display: flex;
		gap: .5rem;
	}
	.listado-cabeza input {
		min-width: 16rem;
		min-height: 42px;
		border: 1px solid var(--border-default);
		border-radius: 12px;
		background: var(--bg-surface);
		color: var(--text-primary);
		padding: .55rem .75rem;
		font: inherit;
		font-size: .85rem;
	}
	.listado-cabeza input:focus {
		border-color: var(--emerald-500);
		outline: 2px solid color-mix(in srgb, var(--emerald-500) 18%, transparent);
	}
	.tabla {
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		text-align: left;
	}
	th,
	td {
		padding: .75rem;
		border-bottom: 1px solid var(--border-subtle);
		vertical-align: top;
	}
	th {
		color: var(--text-muted);
		font-size: .72rem;
		font-weight: 700;
		letter-spacing: .06em;
		text-transform: uppercase;
		white-space: nowrap;
	}
	td {
		color: var(--text-secondary);
		font-size: .85rem;
	}
	.link {
		border: 0;
		background: transparent;
		color: var(--bg-charcoal-deep, var(--text-secondary));
		padding: .35rem .4rem;
		white-space: nowrap;
	}
	.paginacion {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: .75rem;
		margin-top: 1rem;
	}
	.paginacion span {
		color: var(--text-muted);
		font-size: .82rem;
	}
	.overlay {
		position: fixed;
		inset: 0;
		z-index: 100;
		display: flex;
		justify-content: flex-end;
		background: rgba(15, 23, 42, .45);
	}
	.backdrop {
		position: absolute;
		inset: 0;
		border: 0;
		background: transparent;
		cursor: default;
	}
	.detalle {
		position: relative;
		width: min(100%, 32rem);
		height: 100%;
		overflow: auto;
		background: var(--bg-surface);
		padding: 1.5rem;
		box-shadow: -10px 0 30px rgba(15, 23, 42, .14);
	}
	.detalle-cabeza {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
	}
	.detalle dl {
		display: grid;
		grid-template-columns: minmax(8rem, 1fr) minmax(0, 1.5fr);
		gap: 0 1rem;
	}
	.detalle dt,
	.detalle dd {
		margin: 0;
		overflow-wrap: anywhere;
		border-bottom: 1px solid var(--border-subtle);
		padding: .7rem 0;
		font-size: .84rem;
	}
	.detalle dt {
		color: var(--text-muted);
		font-weight: 700;
	}
	.error {
		color: var(--au-danger, #b42318);
	}
	@media (max-width: 720px) {
		.pagina {
			padding: 1rem;
		}
		header.page-header {
			padding: 1rem 1.1rem;
		}
		.qr-panel,
		.listado-cabeza {
			grid-template-columns: 1fr;
			flex-direction: column;
			align-items: stretch;
		}
		.qr-preview {
			justify-self: center;
		}
		.listado-cabeza form {
			width: 100%;
		}
		.listado-cabeza input {
			min-width: 0;
			flex: 1;
		}
		.detalle {
			width: 100%;
		}
		.detalle dl {
			grid-template-columns: minmax(6rem, .8fr) minmax(0, 1.2fr);
		}
	}
</style>
