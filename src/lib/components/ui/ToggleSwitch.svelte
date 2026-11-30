<script lang="ts">
	interface Props {
		checked: boolean;
		label: string;
		ariaLabel?: string;
		disabled?: boolean;
		size?: 'small' | 'medium';
		onToggle: (checked: boolean) => void;
	}

	let {
		checked,
		label,
		ariaLabel,
		disabled = false,
		size = 'small',
		onToggle
	}: Props = $props();
</script>

<div
	class="pesv-toggle"
	class:pesv-toggle--medium={size === 'medium'}
	class:pesv-toggle--disabled={disabled}
	onclick={(event) => event.stopPropagation()}
	onpointerdown={(event) => event.stopPropagation()}
>
	<button
		type="button"
		class="pesv-toggle__control"
		class:pesv-toggle__control--on={checked}
		role="switch"
		aria-checked={checked}
		aria-label={ariaLabel ?? label}
		title={ariaLabel ?? label}
		{disabled}
		onclick={(event) => {
			event.stopPropagation();
			if (!disabled) onToggle(!checked);
		}}
	>
		<span class="pesv-toggle__knob"></span>
	</button>
	<span class="pesv-toggle__label">{label}</span>
</div>

<style>
	.pesv-toggle {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 1.5rem;
		color: var(--text-secondary, #475569);
		font-size: 0.75rem;
		font-weight: 600;
		line-height: 1.25;
		white-space: nowrap;
		cursor: pointer;
		user-select: none;
	}

	.pesv-toggle--medium {
		gap: 0.65rem;
		font-size: 0.84rem;
	}

	.pesv-toggle--disabled {
		cursor: not-allowed;
	}

	.pesv-toggle__control {
		position: relative;
		flex: 0 0 auto;
		width: 2.125rem;
		height: 1.25rem;
		padding: 0;
		border: 1px solid var(--border-default, #cbd5e1);
		border-radius: 999px;
		background: var(--bg-subtle, #e2e8f0);
		cursor: pointer;
		transition:
			background-color 150ms ease,
			border-color 150ms ease,
			box-shadow 150ms ease;
	}

	.pesv-toggle__control--on {
		border-color: var(--emerald-600, #079665);
		background: var(--emerald-600, #079665);
	}

	.pesv-toggle__control:focus-visible {
		outline: 3px solid color-mix(in srgb, var(--emerald-500, #16a34a) 28%, transparent);
		outline-offset: 2px;
	}

	.pesv-toggle__control:disabled {
		cursor: not-allowed;
	}

	.pesv-toggle__knob {
		position: absolute;
		top: 2px;
		left: 2px;
		width: 14px;
		height: 14px;
		border-radius: 50%;
		background: #fff;
		box-shadow: 0 1px 2px rgb(15 23 42 / 22%);
		transition: transform 150ms ease;
	}

	.pesv-toggle__control--on .pesv-toggle__knob {
		transform: translateX(16px);
	}

	.pesv-toggle--medium .pesv-toggle__control {
		width: 2.5rem;
		height: 1.375rem;
	}

	.pesv-toggle--medium .pesv-toggle__knob {
		width: 16px;
		height: 16px;
	}

	.pesv-toggle--medium .pesv-toggle__control--on .pesv-toggle__knob {
		transform: translateX(20px);
	}

	.pesv-toggle--disabled .pesv-toggle__control {
		opacity: 0.55;
	}
</style>
