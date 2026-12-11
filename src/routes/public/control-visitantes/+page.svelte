<script lang="ts">
	import { API_BASE } from '$lib/api/fetchConSesion';
	import { mascota } from '$lib/mascot';

	let nombre = $state('');
	let documento = $state('');
	let empresa = $state('');
	let rh = $state('');
	let eps = $state('');
	let arl = $state('');
	let alergias = $state('');
	let cirugia_o_gripa = $state('');
	let gestion = $state('');
	let pertenencias = $state('');
	let funcionario_visitado = $state('');
	let visita_funcionario = $state('');
	let contacto_emergencia = $state('');
	let telefono_emergencia = $state('');
	let autorizacion_datos = $state(false);
	let enviando = $state(false);
	let guardado = $state(false);
	let error = $state('');

	async function enviar(event: SubmitEvent) {
		event.preventDefault();
		error = '';
		enviando = true;
		try {
			const response = await fetch(`${API_BASE}/api/public/control-visitantes`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					nombre,
					documento,
					empresa,
					rh,
					eps,
					arl,
					alergias,
					cirugia_o_gripa: cirugia_o_gripa === 'si',
					gestion,
					pertenencias,
					funcionario_visitado: visita_funcionario === 'si' ? funcionario_visitado : null,
					contacto_emergencia,
					telefono_emergencia,
					autorizacion_datos
				})
			});
			const data = await response.json();
			if (!response.ok) throw new Error(data.message || 'No se pudo registrar el ingreso.');
			guardado = true;
		} catch (e) {
			error = e instanceof Error ? e.message : 'No se pudo registrar el ingreso.';
		} finally {
			enviando = false;
		}
	}
</script>

<svelte:head><title>Control de ingreso de visitantes</title></svelte:head>
<main class="pagina">
	<header class="page-card page-header">
		<img src={mascota('bienvenida').src} alt={mascota('bienvenida').alt} />
		<div>
			<span>Ingreso de visitantes · Cotransmeq</span>
			<h1>Control de ingreso</h1>
			<p>Completa tus datos antes de ingresar a nuestras instalaciones.</p>
		</div>
	</header>
	{#if guardado}
		<section class="tarjeta page-card exito" role="status">
			<img src={mascota('exito').src} alt="" />
			<h2>Registro recibido</h2>
			<p>Gracias. Informa en recepción que ya diligenciaste el formulario.</p>
		</section>
	{:else}
		<form class="tarjeta page-card" onsubmit={enviar}>
			<p class="intro">
				Estos datos permiten activar el plan de emergencias y atender una contingencia de salud
				durante tu visita. Los campos con * son obligatorios.
			</p>
			<div class="grid">
				<label
					>Nombre del visitante *<input
						bind:value={nombre}
						required
						maxlength="180"
						autocomplete="name"
					/></label
				>
				<label
					>Documento de identificación *<input
						bind:value={documento}
						required
						maxlength="40"
						inputmode="numeric"
					/></label
				>
				<label
					>Empresa que representa *<input
						bind:value={empresa}
						required
						maxlength="180"
						placeholder="Si no aplica, escribe Particular"
					/></label
				>
				<label
					>RH *<select bind:value={rh} required
						><option value="" disabled>Selecciona</option
						>{#each ['A+', 'A-', 'AB+', 'AB-', 'B+', 'B-', 'O+', 'O-'] as tipo}<option value={tipo}
								>{tipo}</option
							>{/each}</select
					></label
				>
				<label>EPS *<input bind:value={eps} required maxlength="180" /></label>
				<label
					>ARL *<input
						bind:value={arl}
						required
						maxlength="180"
						placeholder="Si no aplica, escribe No aplica"
					/></label
				>
				<label
					>¿A qué eres alérgico? *<input
						bind:value={alergias}
						required
						maxlength="500"
						placeholder="Si no tienes alergias, escribe Ninguna"
					/></label
				>
				<label
					>¿Presentas cirugía reciente o cuadro gripal? *<select
						bind:value={cirugia_o_gripa}
						required
						><option value="" disabled>Selecciona</option><option value="si">Sí</option><option
							value="no">No</option
						></select
					></label
				>
				<label
					>¿Qué gestión realizarás? *<input bind:value={gestion} required maxlength="500" /></label
				>
				<label
					>Registro general de pertenencias *<input
						bind:value={pertenencias}
						required
						maxlength="500"
						placeholder="Si no llevas pertenencias, escribe Ninguna"
					/></label
				>
				<label
					>¿Visitas a algún funcionario? *
					<select bind:value={visita_funcionario} required>
						<option value="" disabled>Selecciona</option>
						<option value="si">Sí</option>
						<option value="no">No</option>
					</select>
				</label>
				{#if visita_funcionario === 'si'}
					<label
						>Nombre del funcionario a quien visitas *<input
							bind:value={funcionario_visitado}
							required
							maxlength="180"
						/></label
					>
				{/if}
				<label
					>Nombre del contacto de emergencia *<input
						bind:value={contacto_emergencia}
						required
						maxlength="180"
					/></label
				>
				<label
					>Teléfono del contacto de emergencia *<input
						bind:value={telefono_emergencia}
						required
						maxlength="30"
						type="tel"
					/></label
				>
			</div>
			<label class="consentimiento"
				><input type="checkbox" bind:checked={autorizacion_datos} required /><span
					>Autorizo el tratamiento de mis datos personales, incluidos los de salud, para gestionar
					mi ingreso y atender emergencias o requerimientos de la empresa. *</span
				></label
			>
			{#if error}<p class="error" role="alert">{error}</p>{/if}
			<button disabled={enviando || !autorizacion_datos}
				>{enviando ? 'Guardando…' : 'Registrar ingreso'}</button
			>
		</form>
	{/if}
</main>

<style>
	.pagina {
		display: flex;
		width: min(100%, 1600px);
		margin-inline: auto;
		min-height: 100dvh;
		flex-direction: column;
		gap: 1rem;
		padding: 1.5rem;
		background: var(--bg-base, #fcfcfb);
		color: var(--text-primary, #0f172a);
	}
	header.page-header {
		display: flex;
		align-items: center;
		gap: 1rem;
		margin: 0;
		padding: 1.1rem 1.5rem;
	}
	.page-header img {
		width: 76px;
		height: 76px;
		flex: none;
		object-fit: contain;
	}
	.page-header span {
		display: inline-block;
		margin-bottom: .25rem;
		color: var(--au-primary-strong, var(--text-muted));
		font-size: .7rem;
		font-weight: 700;
		letter-spacing: .1em;
		text-transform: uppercase;
	}
	h1 {
		margin: 0;
		color: var(--text-primary);
		font-family: var(--font-display);
		font-size: clamp(1.5rem, 2vw, 1.8rem);
		font-weight: 800;
		letter-spacing: -.025em;
		line-height: 1.15;
	}
	.page-header p,
	.intro {
		margin: .35rem 0 0;
		color: var(--text-muted);
		font-size: .86rem;
		line-height: 1.5;
	}
	.tarjeta {
		padding: clamp(1.25rem, 2vw, 2rem);
	}
	.intro {
		margin: 0 0 1.25rem;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 1rem;
	}
	label {
		display: flex;
		min-width: 0;
		flex-direction: column;
		gap: .45rem;
		color: var(--text-secondary, #334155);
		font-size: .84rem;
		font-weight: 650;
	}
	input,
	select {
		width: 100%;
		min-width: 0;
		min-height: 44px;
		border: 1px solid var(--border-default, #e2e8f0);
		border-radius: 12px;
		background: var(--bg-surface, #fff);
		color: var(--text-primary, #0f172a);
		padding: .6rem .8rem;
		font: inherit;
		font-weight: 450;
	}
	input::placeholder {
		color: var(--text-very-muted, #94a3b8);
	}
	input:focus,
	select:focus {
		border-color: var(--emerald-500);
		outline: 2px solid color-mix(in srgb, var(--emerald-500) 18%, transparent);
		outline-offset: 1px;
	}
	.consentimiento {
		display: flex;
		flex-direction: row;
		align-items: flex-start;
		gap: .65rem;
		margin: 1.25rem 0;
		color: var(--text-secondary);
		line-height: 1.5;
		font-weight: 450;
	}
	.consentimiento input {
		width: 20px;
		height: 20px;
		min-height: auto;
		flex: none;
		margin: 2px 0 0;
		padding: 0;
		accent-color: var(--accion);
	}
	button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: 44px;
		border: 0;
		border-radius: 14px;
		background: var(--accion);
		color: #fff;
		padding: .7rem 1.2rem;
		font: inherit;
		font-size: .875rem;
		font-weight: 800;
		cursor: pointer;
		box-shadow: var(--shadow-btn);
		transition: background .15s var(--ease-apple), transform .15s var(--ease-apple);
	}
	button:hover:not(:disabled) {
		background: var(--accion-hover);
	}
	button:disabled {
		opacity: .55;
		cursor: not-allowed;
		box-shadow: none;
	}
	.exito {
		text-align: center;
		padding: 2.5rem;
	}
	.exito img {
		width: 120px;
		height: 120px;
		object-fit: contain;
	}
	.exito h2 {
		margin: .5rem 0;
		color: var(--text-primary);
		font-size: 1.45rem;
	}
	.exito p {
		color: var(--text-muted);
	}
	.error {
		color: var(--au-danger, #b42318);
	}
	@media (min-width: 1024px) {
		.grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	@media (min-width: 1536px) {
		.grid {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
	@media (max-width: 640px) {
		.pagina {
			padding: 1rem;
		}
		header.page-header {
			align-items: flex-start;
			padding: 1rem;
		}
		.page-header img {
			width: 60px;
			height: 60px;
		}
		.grid {
			grid-template-columns: 1fr;
			gap: .85rem;
		}
		.tarjeta {
			padding: 1.1rem;
		}
		.exito {
			padding: 1.5rem 1.1rem;
		}
	}
</style>
