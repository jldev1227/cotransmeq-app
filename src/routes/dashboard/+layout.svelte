<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { desuscribirAlCerrarSesion } from '$lib/notificaciones/webPush';
	import { authStore, type AuthState } from '$lib/stores/auth';
	import { socketManager } from '$lib/socket';
	import { sidebarStore } from '$lib/stores/sidebar';
	import Sidebar from '$lib/components/Sidebar.svelte';
	import Header from '$lib/components/Header.svelte';
	import AsistentePanel from '$lib/components/asistente/AsistentePanel.svelte';
	import { asistenteAbierto } from '$lib/stores/asistente';
	import GuiaVisor from '$lib/components/asistente/GuiaVisor.svelte';
	import AuthLoading from '$lib/components/auth/AuthLoading.svelte';
	import { fade } from 'svelte/transition';
	import { toast } from '$lib/stores/toast';
	import { isTokenExpired, getTimeUntilExpiration } from '$lib/utils/jwt';
	import { page } from '$app/stores';
	import {
		checkAccess,
		AREA_LABELS,
		type Area
	} from '$lib/config/permissions';
	import { MENU_ITEMS } from '$lib/config/menu';

	let mounted = $state(false);
	let authState = $state<AuthState>({ user: null, token: null, isLoading: false, error: null });
	let rutaNoEncontrada = $state(false);
	let tokenCheckInterval: ReturnType<typeof setInterval> | null = null;
	let bajaAuthStore: (() => void) | undefined;
	let bajaClasificacionPesv: (() => void) | undefined;
	let observadorModoAuditoria: ((event: StorageEvent) => void) | undefined;

	// Modal sesión cerrada remotamente
	let sesionCerradaModal = false;
	let sesionCerradaMotivoMsg = '';
	let sesionCerradaCountdown = 5;
	let sesionCerradaTimer: ReturnType<typeof setInterval> | null = null;

	function mostrarSesionCerrada(motivo: string) {
		sesionCerradaMotivoMsg = motivo;
		sesionCerradaModal = true;
		sesionCerradaCountdown = 5;
		if (sesionCerradaTimer) clearInterval(sesionCerradaTimer);
		sesionCerradaTimer = setInterval(() => {
			sesionCerradaCountdown -= 1;
			if (sesionCerradaCountdown <= 0) {
				if (sesionCerradaTimer) clearInterval(sesionCerradaTimer);
				authStore.logout();
			}
		}, 1000);
	}

	let user = $derived(authState.user);
	let token = $derived(authState.token);
	const rutaDeRetorno = $derived.by(() => {
		if (!user) return { href: '/dashboard', label: 'Volver al inicio' };
		const puedeEntrar = (moduleId: string) =>
			checkAccess(user?.area, moduleId, user?.permisos_rutas, user?.id).allowed;

		if (puedeEntrar('dashboard')) return { href: '/dashboard', label: 'Volver al inicio' };
		const primerModulo = MENU_ITEMS.find((item) =>
			item.id !== 'dashboard' && puedeEntrar(item.permissionId ?? item.id)
		);
		if (primerModulo) return { href: primerModulo.href, label: `Ir a ${primerModulo.label}` };

		/// `perfil` queda accesible incluso cuando la lista blanca no incluye
		/// módulos de menú; así el enlace de salida nunca vuelve al mismo 404.
		return { href: '/dashboard/perfil', label: 'Ir a mi perfil' };
	});

	// El guardado reactivo mantiene el 404 sincronizado con ruta y permisos del usuario.
	$effect(() => {
		const pathname = $page.url.pathname;
		if (mounted && user) checkRoutePermission(pathname);
	});

	function checkRoutePermission(pathname: string) {
		const match = pathname.match(/^\/dashboard(?:\/([^/]+))?/);
		if (!match) return;
		const esRecorridos = pathname.startsWith('/dashboard/conductores/recorridos');
		// El Centro de evidencias conserva su ruta y permiso HSEQ del dashboard.
		const esCentroEvidencias = pathname.startsWith('/dashboard/plan-trabajo');
		const moduleId = esRecorridos
			? 'recorridos'
			: esCentroEvidencias
				? 'acciones-correctivas'
				: match[1] ?? 'dashboard';

		const { allowed } = checkAccess(user?.area, moduleId, user?.permisos_rutas, user?.id);

		if (!allowed) {
			rutaNoEncontrada = true;
			return;
		}
		rutaNoEncontrada = false;
	}

	/**
	 * Verifica si el token ha expirado y cierra sesión automáticamente
	 */
	function checkTokenExpiration() {
		if (!token) {
			return;
		}

		const expired = isTokenExpired(token);

		if (expired) {
			toast.error('Tu sesión ha expirado. Por favor, inicia sesión nuevamente.');
			authStore.logout();
			return;
		}

		const timeRemaining = getTimeUntilExpiration(token);
		const minutesRemaining = Math.floor(timeRemaining / 1000 / 60);

		// Advertir cuando quedan 5 minutos o menos
		if (minutesRemaining <= 5 && minutesRemaining > 0) {
			toast.warning(`Tu sesión expirará en ${minutesRemaining} minutos. Guarda tu trabajo.`);
		}
	}

	/// La función de baja que devuelve `on()`. Antes se llamaba a
	/// `off('sesion-cerrada')` sin handler, que quita los listeners de todos.
	let bajaSesionCerrada: (() => void) | undefined;

	onMount(() => {
		// La suscripción explícita conecta el store legacy con runes y evita que
		// el layout permanezca en carga tras hidratar usuario y token.
		bajaAuthStore = authStore.subscribe((state) => {
			authState = state;
		});
		void authStore.init();
		mounted = true;

		// Verificar token inmediatamente
		checkTokenExpiration();

		// Verificar token cada 60 segundos (1 minuto)
		tokenCheckInterval = setInterval(() => {
			checkTokenExpiration();
		}, 60000);

		// Escuchar cierre de sesión remoto
		bajaSesionCerrada = socketManager.on('sesion-cerrada', (data: { motivo: string }) => {
			mostrarSesionCerrada(data?.motivo || 'Tu sesión fue cerrada por un administrador.');
		});
		bajaClasificacionPesv = socketManager.on('pesv:clasificacion-actualizada', () => {
			if (authState.user?.modo_auditoria_pesv) window.location.reload();
		});
		observadorModoAuditoria = (event: StorageEvent) => {
			if (event.key !== 'transmeralda_user' || !event.newValue) return;
			try {
				const nuevoModo = JSON.parse(event.newValue)?.modo_auditoria_pesv === true;
				if (nuevoModo !== (authState.user?.modo_auditoria_pesv === true)) window.location.reload();
			} catch { /* Ignora datos de perfil inválidos en otra pestaña. */ }
		};
		window.addEventListener('storage', observadorModoAuditoria);
	});

	onDestroy(() => {
		if (tokenCheckInterval) clearInterval(tokenCheckInterval);
		if (sesionCerradaTimer) clearInterval(sesionCerradaTimer);
		bajaSesionCerrada?.();
		bajaClasificacionPesv?.();
		if (observadorModoAuditoria) window.removeEventListener('storage', observadorModoAuditoria);
		bajaAuthStore?.();
	});

	function handleSectionChange(event: CustomEvent) {
		// Manejar cambio de sección si es necesario
		console.log('Sección cambiada:', event.detail.section);
	}

	function handleToggleCollapse() {
		sidebarStore.toggle();
	}

	async function handleLogout() {
		/// Solo el cierre de sesión explícito apaga los avisos de este navegador.
		/// Si la sesión expira sola, el usuario sigue recibiéndolos: es justo
		/// cuando no tiene la app abierta.
		///
		/// En este orden: la desuscripción necesita la sesión viva, y
		/// `cerrarSesion` la cierra en el backend. Las dos tienen plazo corto.
		await desuscribirAlCerrarSesion();
		await authStore.cerrarSesion();
	}
</script>

<svelte:head>
	<title>Dashboard - Cotransmeq</title>
</svelte:head>

{#if mounted && user}
	<div class="min-h-screen" style="background-color: var(--bg-base);" in:fade={{ duration: 400 }}>
		<!-- Sidebar -->
		<Sidebar
			isCollapsed={$sidebarStore}
			on:sectionChange={handleSectionChange}
			on:toggleCollapse={handleToggleCollapse}
		/>

		<!-- Main Content Area -->
		<div class="flex flex-col overflow-hidden">
			<!-- Header -->
			<Header
				userName={user?.nombre || 'Usuario'}
				userEmail={user?.correo || 'usuario@cotransmeq.com'}
				userRole={user?.area && Array.isArray(user.area) && user.area.length > 0 ? user.area.map((a: string) => AREA_LABELS[a as Area] || a).join(', ') : 'Usuario'}
				isCollapsed={$sidebarStore}
				showSessionTimer={false}
				on:logout={handleLogout}
			/>

			<!-- Asistente de IA: panel lateral que abre el disparador de la cabecera (o ⌘K). -->
			<AsistentePanel />
			<GuiaVisor />

			<!-- Page Content -->
			<main
				class="flex-1 overflow-x-hidden overflow-y-auto pt-16 {$sidebarStore
					? 'lg:ml-24'
					: 'lg:ml-64'} apple-transition"
				class:con-asistente={$asistenteAbierto}
			>
				<!-- Slot para el contenido de las páginas. El `key` por pathname
				     remonta la página cuando se pasa de /liquidaciones/A a
				     /liquidaciones/B: SvelteKit reutiliza el componente y las
				     páginas que cargan en onMount se quedaban con el registro
				     anterior (solo cambiaba la URL). Los parámetros de consulta
				     no remontan: los filtros y modales por URL siguen igual. -->
				{#if rutaNoEncontrada}
					<section class="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-center justify-center gap-3 px-6 text-center" role="status">
						<p class="text-xs font-bold uppercase tracking-[.18em] text-[var(--text-muted)]">404 · No encontrado</p>
						<h1 class="text-2xl font-bold text-[var(--text-primary)]">Esta ruta no está disponible</h1>
						<p class="text-sm text-[var(--text-muted)]">La dirección no existe o no tienes acceso a ella.</p>
						<a class="btn-primary mt-2" href={rutaDeRetorno.href}>{rutaDeRetorno.label}</a>
					</section>
				{:else}
					{#key $page.url.pathname}
						<slot />
					{/key}
				{/if}
			</main>
		</div>
	</div>

	<!-- ─── Modal: Sesión cerrada remotamente ───────────────────────────────── -->
	{#if sesionCerradaModal}
		<!-- Backdrop con blur (paleta landing) -->
		<button
			type="button"
			class="fixed inset-0 z-[9999] cursor-default border-0 p-0"
			style="background: linear-gradient(135deg, rgba(15, 23, 42, 0.40), rgba(20, 83, 45, 0.55)); backdrop-filter: blur(8px) saturate(120%); -webkit-backdrop-filter: blur(8px) saturate(120%);"
			aria-label="Cerrar modal"
			transition:fade={{ duration: 200 }}
		></button>

		<div
			class="fixed inset-0 z-[9999] flex items-center justify-center p-4"
			role="dialog"
			aria-modal="true"
		>
			<div
				class="w-full max-w-sm overflow-hidden"
				style="background-color: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: 24px; box-shadow: 0 24px 64px rgba(0, 0, 0, 0.18);"
			>
				<!-- Banda superior (gradiente rojo editorial) -->
				<div
					class="flex items-center gap-3 px-6 py-5"
					style="background: linear-gradient(135deg, #dc2626, #b91c1c);"
				>
					<div class="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-white/20">
						<svg class="h-5 w-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
							<path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
						</svg>
					</div>
					<div>
						<h2 class="font-display text-base font-medium text-white">Sesión cerrada</h2>
						<p class="text-xs text-red-100">Acción realizada por un administrador</p>
					</div>
				</div>

				<!-- Cuerpo -->
				<div class="px-6 py-6 text-center">
					<p class="mb-5 text-sm leading-relaxed" style="color: var(--text-secondary);">
						{sesionCerradaMotivoMsg}
					</p>
					<div class="flex flex-col items-center gap-2">
						<div class="relative flex h-16 w-16 items-center justify-center">
							<svg class="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 36 36">
								<circle cx="18" cy="18" r="15.9" fill="none" stroke="#fee2e2" stroke-width="3"/>
								<circle cx="18" cy="18" r="15.9" fill="none" stroke="#dc2626" stroke-width="3"
									stroke-dasharray="100"
									stroke-dashoffset="{100 - (sesionCerradaCountdown / 5) * 100}"
									stroke-linecap="round"
									style="transition: stroke-dashoffset 0.9s linear;"/>
							</svg>
							<span class="font-display text-2xl font-medium text-red-600">{sesionCerradaCountdown}</span>
						</div>
						<p class="text-xs" style="color: var(--text-very-muted);">Redirigiendo al inicio de sesión…</p>
					</div>
				</div>

				<!-- Footer -->
				<div class="border-t px-6 py-4" style="border-color: var(--border-subtle);">
					<button
						on:click={() => { if (sesionCerradaTimer) clearInterval(sesionCerradaTimer); authStore.logout(); }}
						class="btn-primary w-full"
						style="background: linear-gradient(135deg, #dc2626, #b91c1c); box-shadow: 0 4px 16px rgba(220,38,38,0.3);"
					>
						Ir a inicio de sesión ahora
					</button>
				</div>
			</div>
		</div>
	{/if}

{:else}
	<!-- Estado de carga: la misma pantalla de espera que el acceso, con la mascota. -->
	<AuthLoading texto="Cargando el panel…" />
{/if}

<style>
	/* El panel del asistente (420px, fijo a la derecha) EMPUJA el contenido en
	   vez de taparlo: en escritorio el usuario sigue viendo la tabla completa
	   mientras pregunta. Por debajo de 1024px (mismo corte que el sidebar) no
	   hay sitio para los dos: el panel va encima, como en móvil. */
	@media (min-width: 1024px) {
		main.con-asistente {
			margin-right: 420px;
		}
	}
</style>
