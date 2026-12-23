<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import type { Snippet } from 'svelte';
	import UniverAuthGuard from '$lib/components/univer/UniverAuthGuard.svelte';
	import UniverShell from '$lib/components/univer/UniverShell.svelte';
	import AsistenteCanvas from '$lib/components/asistente/AsistenteCanvas.svelte';
	import '$lib/components/univer/toolbar.css';

	interface Props {
		children: Snippet;
	}
	let { children }: Props = $props();

	onMount(() => {
		document.documentElement.classList.add('univer-shell-active');
		document.body.classList.add('univer-shell-active');
	});
	onDestroy(() => {
		document.documentElement.classList.remove('univer-shell-active');
		document.body.classList.remove('univer-shell-active');
	});
</script>

<UniverAuthGuard moduleId="viaticos" redirectTo="/dashboard/viaticos">
	<UniverShell>
		{@render children()}
	</UniverShell>
	<AsistenteCanvas />
</UniverAuthGuard>
