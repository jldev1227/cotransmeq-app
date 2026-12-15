<script lang="ts">
	import { tick } from 'svelte';
	import { fade } from 'svelte/transition';

	export let value = '';
	export let error = '';
	export let disabled = false;

	type MetodoFirma = 'adjuntar' | 'dibujar';
	const MAX_FILE_SIZE = 8 * 1024 * 1024;
	const MAX_IMAGE_WIDTH = 1200;
	const MAX_IMAGE_HEIGHT = 450;

	let metodo: MetodoFirma = 'adjuntar';
	let firmaAdjunta = '';
	let firmaDibujada = '';
	let nombreArchivo = '';
	let errorArchivo = '';
	let fileInput: HTMLInputElement;
	let canvas: HTMLCanvasElement;
	let ctx: CanvasRenderingContext2D | null = null;
	let isDrawing = false;
	let isEmpty = true;

	async function cambiarMetodo(nuevoMetodo: MetodoFirma) {
		if (disabled || metodo === nuevoMetodo) return;
		metodo = nuevoMetodo;
		value = nuevoMetodo === 'adjuntar' ? firmaAdjunta : firmaDibujada;
		errorArchivo = '';

		if (nuevoMetodo === 'dibujar') {
			await tick();
			inicializarCanvas();
			if (firmaDibujada) dibujarImagenExistente(firmaDibujada);
		}
	}

	function abrirSelectorArchivo() {
		if (!disabled) fileInput?.click();
	}

	async function manejarArchivo(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const archivo = input.files?.[0];
		if (archivo) await procesarArchivo(archivo);
		input.value = '';
	}

	async function manejarDrop(event: DragEvent) {
		event.preventDefault();
		if (disabled) return;
		const archivo = event.dataTransfer?.files?.[0];
		if (archivo) await procesarArchivo(archivo);
	}

	async function procesarArchivo(archivo: File) {
		const tiposPermitidos = ['image/png', 'image/jpeg', 'image/webp'];
		if (!tiposPermitidos.includes(archivo.type)) {
			errorArchivo = 'Adjunta una imagen PNG, JPG o WebP.';
			return;
		}
		if (archivo.size > MAX_FILE_SIZE) {
			errorArchivo = 'La imagen no puede superar los 8 MB.';
			return;
		}

		const urlTemporal = URL.createObjectURL(archivo);
		try {
			const imagen = new Image();
			await new Promise<void>((resolve, reject) => {
				imagen.onload = () => resolve();
				imagen.onerror = () => reject(new Error('No se pudo leer la imagen.'));
				imagen.src = urlTemporal;
			});

			const escala = Math.min(
				1,
				MAX_IMAGE_WIDTH / imagen.naturalWidth,
				MAX_IMAGE_HEIGHT / imagen.naturalHeight
			);
			const normalizador = document.createElement('canvas');
			normalizador.width = Math.max(1, Math.round(imagen.naturalWidth * escala));
			normalizador.height = Math.max(1, Math.round(imagen.naturalHeight * escala));
			const contexto = normalizador.getContext('2d');
			if (!contexto) throw new Error('El navegador no pudo procesar la imagen.');
			contexto.drawImage(imagen, 0, 0, normalizador.width, normalizador.height);

			firmaAdjunta = normalizador.toDataURL('image/png');
			nombreArchivo = archivo.name;
			value = firmaAdjunta;
			error = '';
			errorArchivo = '';
		} catch (error: any) {
			errorArchivo = error?.message || 'No se pudo procesar la imagen.';
		} finally {
			URL.revokeObjectURL(urlTemporal);
		}
	}

	function quitarImagen() {
		firmaAdjunta = '';
		nombreArchivo = '';
		value = '';
		errorArchivo = '';
	}

	function inicializarCanvas() {
		if (!canvas) return;
		const rect = canvas.getBoundingClientRect();
		if (!rect.width || !rect.height) return;
		const dpr = window.devicePixelRatio || 1;
		canvas.width = Math.round(rect.width * dpr);
		canvas.height = Math.round(rect.height * dpr);
		ctx = canvas.getContext('2d');
		if (!ctx) return;
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.strokeStyle = '#c2410c';
		ctx.lineWidth = 2.5;
		ctx.lineCap = 'round';
		ctx.lineJoin = 'round';
		isEmpty = !firmaDibujada;
	}

	function dibujarImagenExistente(dataUrl: string) {
		const imagen = new Image();
		imagen.onload = () => {
			if (!ctx || !canvas) return;
			const rect = canvas.getBoundingClientRect();
			const escala = Math.min(rect.width / imagen.width, rect.height / imagen.height);
			const width = imagen.width * escala;
			const height = imagen.height * escala;
			ctx.drawImage(imagen, (rect.width - width) / 2, (rect.height - height) / 2, width, height);
			isEmpty = false;
		};
		imagen.src = dataUrl;
	}

	function getPointerPosition(event: PointerEvent): { x: number; y: number } {
		const rect = canvas.getBoundingClientRect();
		return { x: event.clientX - rect.left, y: event.clientY - rect.top };
	}

	function startDrawing(event: PointerEvent) {
		if (disabled || !ctx || !canvas) return;
		event.preventDefault();
		canvas.setPointerCapture?.(event.pointerId);
		isDrawing = true;
		const pos = getPointerPosition(event);
		ctx.beginPath();
		ctx.moveTo(pos.x, pos.y);
	}

	function draw(event: PointerEvent) {
		if (!isDrawing || disabled || !ctx) return;
		event.preventDefault();
		const pos = getPointerPosition(event);
		ctx.lineTo(pos.x, pos.y);
		ctx.stroke();
		isEmpty = false;
		error = '';
	}

	function stopDrawing() {
		if (!isDrawing) return;
		isDrawing = false;
		if (canvas && !isEmpty) {
			firmaDibujada = canvas.toDataURL('image/png');
			value = firmaDibujada;
		}
	}

	function limpiarDibujo() {
		if (!canvas || !ctx) return;
		const rect = canvas.getBoundingClientRect();
		ctx.clearRect(0, 0, rect.width, rect.height);
		firmaDibujada = '';
		value = '';
		isEmpty = true;
	}
</script>

<div class="space-y-2.5">
	<div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
		<p class="block text-sm font-semibold text-[#0F1F1A]">
			Firma <span class="text-red-500">*</span>
		</p>
		<p class="text-xs text-gray-500">Adjunta una imagen o dibuja tu firma.</p>
	</div>

	<div class="grid grid-cols-2 gap-1 rounded-xl bg-gray-100 p-1" role="tablist" aria-label="Método para firmar">
		<button
			type="button"
			role="tab"
			aria-selected={metodo === 'adjuntar'}
			tabindex={metodo === 'adjuntar' ? 0 : -1}
			onclick={() => cambiarMetodo('adjuntar')}
			disabled={disabled}
			class="rounded-lg px-3 py-2 text-sm font-semibold transition {metodo === 'adjuntar'
				? 'bg-white text-[#c2410c] shadow-sm'
				: 'text-gray-600 hover:text-gray-900'} disabled:cursor-not-allowed disabled:opacity-50"
		>
			<span class="inline-flex items-center justify-center gap-2">
				<svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="1.8" aria-hidden="true">
					<path stroke-linecap="round" stroke-linejoin="round" d="M12 16V4m0 0L7 9m5-5 5 5M5 14v4a2 2 0 002 2h10a2 2 0 002-2v-4" />
				</svg>
				Adjuntar firma
			</span>
		</button>
		<button
			type="button"
			role="tab"
			aria-selected={metodo === 'dibujar'}
			tabindex={metodo === 'dibujar' ? 0 : -1}
			onclick={() => cambiarMetodo('dibujar')}
			disabled={disabled}
			class="rounded-lg px-3 py-2 text-sm font-semibold transition {metodo === 'dibujar'
				? 'bg-white text-[#c2410c] shadow-sm'
				: 'text-gray-600 hover:text-gray-900'} disabled:cursor-not-allowed disabled:opacity-50"
		>
			<span class="inline-flex items-center justify-center gap-2">
				<svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="1.8" aria-hidden="true">
					<path stroke-linecap="round" stroke-linejoin="round" d="m16.862 4.487 2.651 2.651M7 17l3.5-.7L19.1 7.7a1.875 1.875 0 00-2.65-2.65L7.85 13.65 7 17Zm0 0L5 19m2-2 2-2" />
				</svg>
				Dibujar firma
			</span>
		</button>
	</div>

	{#if metodo === 'adjuntar'}
		<div
			class="rounded-xl border border-dashed {error || errorArchivo
				? 'border-red-300 bg-red-50/30'
				: 'border-gray-300 bg-white'} p-3 transition-colors"
			role="region"
			aria-label="Zona para adjuntar firma"
		ondragover={(event) => event.preventDefault()}
		ondrop={manejarDrop}
		>
			<input
				bind:this={fileInput}
				class="sr-only"
				type="file"
				accept="image/png,image/jpeg,image/webp"
				disabled={disabled}
				onchange={manejarArchivo}
				aria-label="Seleccionar imagen de firma"
			/>

			{#if firmaAdjunta}
				<div class="flex flex-wrap items-center justify-between gap-3">
					<div class="flex min-w-0 items-center gap-3">
						<div class="flex h-20 w-32 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-gray-50 p-2">
							<img src={firmaAdjunta} alt="Vista previa de la firma adjunta" class="max-h-full max-w-full object-contain" />
						</div>
						<div class="min-w-0">
							<p class="text-sm font-semibold text-gray-800">Firma lista para enviar</p>
							<p class="mt-0.5 truncate text-xs text-gray-500">{nombreArchivo}</p>
							<p class="mt-1 text-xs text-gray-500">Imagen optimizada y guardada como PNG.</p>
						</div>
					</div>
					<div class="flex shrink-0 items-center gap-2">
						<button type="button" class="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50" onclick={abrirSelectorArchivo} disabled={disabled}>
							Cambiar
						</button>
						<button type="button" class="rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50" onclick={quitarImagen} disabled={disabled}>
							Quitar
						</button>
					</div>
				</div>
			{:else}
				<div class="flex min-h-32 flex-col items-center justify-center gap-1.5 text-center">
					<div class="mb-1 flex h-9 w-9 items-center justify-center rounded-full bg-[#fff1e8] text-[#c2410c]">
						<svg class="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="1.8" aria-hidden="true">
							<path stroke-linecap="round" stroke-linejoin="round" d="M12 16V4m0 0L7 9m5-5 5 5M5 14v4a2 2 0 002 2h10a2 2 0 002-2v-4" />
						</svg>
					</div>
					<p class="text-sm font-medium text-gray-700">Arrastra tu firma aquí o</p>
					<button type="button" class="text-sm font-semibold text-[#c2410c] underline-offset-2 hover:underline disabled:opacity-50" onclick={abrirSelectorArchivo} disabled={disabled}>
						selecciona una imagen
					</button>
					<p class="text-xs text-gray-500">PNG, JPG o WebP · máximo 8 MB</p>
				</div>
			{/if}
		</div>
	{:else}
		<div class="relative">
			<canvas
				bind:this={canvas}
				class="h-48 w-full cursor-crosshair rounded-xl border-2 {error
					? 'border-red-300 bg-red-50/30'
					: 'border-gray-300 bg-white'} touch-none transition-colors {disabled
					? 'cursor-not-allowed opacity-50'
					: ''}"
				onpointerdown={startDrawing}
				onpointermove={draw}
				onpointerup={stopDrawing}
				onpointercancel={stopDrawing}
				onpointerleave={stopDrawing}
				aria-label="Área para dibujar la firma"
			></canvas>

			{#if isEmpty && !disabled}
				<div class="pointer-events-none absolute inset-0 flex items-center justify-center text-gray-400" transition:fade={{ duration: 200 }}>
					<div class="text-center">
						<svg class="mx-auto h-8 w-8 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
							<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
						</svg>
						<p class="mt-2 text-sm">Firma aquí</p>
					</div>
				</div>
			{/if}

			{#if !isEmpty && !disabled}
				<button type="button" onclick={limpiarDibujo} class="absolute right-2 top-2 flex items-center gap-1 rounded-lg bg-white/90 px-3 py-1.5 text-xs font-medium text-gray-700 shadow-sm transition-all hover:bg-white hover:shadow-md" transition:fade={{ duration: 200 }}>
					<svg class="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
					</svg>
					Limpiar firma
				</button>
			{/if}
		</div>
	{/if}

	{#if errorArchivo}
		<p class="text-sm text-red-600" role="alert">{errorArchivo}</p>
	{/if}
	{#if error}
		<p class="text-sm text-red-600" transition:fade={{ duration: 200 }}>{error}</p>
	{/if}
</div>
