<script lang="ts">
	import ModalBase from '$lib/components/ui/ModalBase.svelte';

	interface Props {
		nombreHoja: string;
		conceptos: { nombre: string; valor: number }[];
		bloqueada?: boolean;
		motivoBloqueo?: string;
		guardando?: boolean;
		onAgregar: (nombre: string, valor: number) => void;
		onEliminar: (nombre: string) => void;
		onClose: () => void;
	}
	let { nombreHoja, conceptos, bloqueada = false, motivoBloqueo = '', guardando = false,
		onAgregar, onEliminar, onClose }: Props = $props();
	let nombre = $state('');
	let importe = $state('');
	let error = $state('');
	const dinero = (v: number) => new Intl.NumberFormat('es-CO', {
		style: 'currency', currency: 'COP', maximumFractionDigits: 2
	}).format(v);
	function agregar() {
		error = '';
		const concepto = nombre.trim();
		const limpio = importe.trim().replace(/\s|\$/g, '').replace(/\./g, '').replace(',', '.');
		const valor = Number(limpio);
		if (!concepto || concepto.length > 200) { error = 'Escribe un concepto de hasta 200 caracteres.'; return; }
		if (conceptos.some((c) => c.nombre.trim().toLowerCase() === concepto.toLowerCase())) {
			error = 'Ese descuento ya existe. Cambia su valor en la celda del desprendible.'; return;
		}
		if (!limpio || !Number.isFinite(valor) || valor <= 0) {
			error = 'Escribe un importe positivo para descontar.'; return;
		}
		onAgregar(concepto, valor);
		nombre = '';
		importe = '';
	}
</script>

<ModalBase open={true} eyebrow={nombreHoja} title="Deducciones adicionales"
	subtitle="Descuentos manuales distintos de salud, pensión y anticipos. Reducen el neto del desprendible."
	tamano="md" bloqueado={guardando} oncerrar={onClose}>
	{#if bloqueada}<p class="aviso">{motivoBloqueo}</p>{/if}
	{#if conceptos.length}
		<ul class="lista">
			{#each conceptos as concepto (concepto.nombre)}
				<li><span>{concepto.nombre}</span><strong>{dinero(concepto.valor)}</strong>
					<button type="button" disabled={bloqueada || guardando}
						aria-label="Quitar {concepto.nombre}" onclick={() => onEliminar(concepto.nombre)}>Quitar</button></li>
			{/each}
		</ul>
	{/if}
	<div class="campos">
		<label>Concepto<input bind:value={nombre} maxlength="200" placeholder="Ej. Préstamo de empleado"
			disabled={bloqueada || guardando} /></label>
		<label>Valor a descontar<input bind:value={importe} inputmode="decimal" placeholder="0"
			disabled={bloqueada || guardando} /></label>
	</div>
	{#if error}<p class="error" role="alert">{error}</p>{/if}
	<button type="button" class="agregar" disabled={bloqueada || guardando} onclick={agregar}>
		{guardando ? 'Guardando…' : 'Agregar descuento'}
	</button>
</ModalBase>

<style>
	.aviso, .error { color: #a12921; font-size: 13px; }
	.lista { list-style: none; margin: 0 0 18px; padding: 0; border: 1px solid var(--border-default);
		border-radius: 12px; overflow: hidden; }
	.lista li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center;
		gap: 12px; padding: 10px 12px; border-bottom: 1px solid var(--border-default); font-size: 13px; }
	.lista li:last-child { border-bottom: 0; }
	.lista strong { white-space: nowrap; }
	.lista button { border: 1px solid var(--border-default); border-radius: 8px; padding: 6px 9px;
		background: var(--bg-surface); color: #a12921; cursor: pointer; }
	.campos { display: grid; grid-template-columns: minmax(0, 1fr) 170px; gap: 12px; }
	.campos label { display: grid; gap: 5px; font-size: 12px; font-weight: 650; }
	.campos input { min-width: 0; width: 100%; padding: 10px; border: 1px solid var(--border-default);
		border-radius: 9px; background: var(--bg-surface); color: var(--text-primary); font: inherit; }
	.agregar { margin-top: 14px; padding: 10px 14px; border: 0; border-radius: 9px;
		background: var(--accion); color: white; font: inherit; font-weight: 700; cursor: pointer; }
	button:disabled { opacity: .5; cursor: not-allowed; }
	@media (max-width: 36rem) { .campos { grid-template-columns: 1fr; }
		.lista li { grid-template-columns: minmax(0, 1fr) auto; }
		.lista button { grid-column: 2; } }
</style>
