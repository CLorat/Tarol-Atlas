<!--
  @component
  A link's `interface` in the model's forms (AddLink, ChangeLink, RemoveLink): a choice of the active interfaces, each
  named with its component and what it offers (`ERP/erp-db:sql · Oracle Net 1521/TCP`). ScreenApp's default picker names
  a row by its first text column, the bare name (`https`), which a person can't tell apart (Tarol-Svelte 11,
  docs/upstream-suggestions.md).

  With `show="target"` it is AddLink's `target` instead: the interface's component, shown and not chosen, so the two can't
  disagree (the model refuses that: `Link.InterfaceOfOtherComponent`). Choosing an interface sets it.
-->
<script lang="ts">
    import type { Form } from '@clorat/tarol-svelte';
    import { Field, Select } from '@clorat/tarol-design';
    import type { InterfacesRow } from './api';
    import { offers } from './connections';

    interface Props {
        form: Form<Record<string, unknown>, unknown>;
        /** The input's path (`interface`, `target`). */
        path: string;
        label: string;
        /** Every interface of the landscape, with its component's and system's names (the Interfaces list). */
        interfaces: readonly InterfacesRow[];
        /** The interface to choose, or the target that follows from it. */
        show?: 'interface' | 'target';
        /** The text of the target before an interface is chosen. */
        pending?: string;
    }

    const { form, path, label, interfaces, show = 'interface', pending = '' }: Props = $props();

    const name = (i: InterfacesRow): string => `${i.systemName ?? ''}/${i.componentName ?? ''}`;
    const options = $derived(
        interfaces
            .filter((i) => i.state === 'Active')
            .map((i) => ({ value: i.id, label: `${name(i)}:${i.name} · ${offers(i)}` }))
            .sort((a, b) => a.label.localeCompare(b.label, 'en')),
    );
    const value = $derived(typeof form.values[path] === 'string' ? form.values[path] : null);
    const chosen = $derived(interfaces.find((i) => i.id === form.values['interface']));

    $effect(() => form.register(path));

    function choose(e: Event): void {
        const id = (e.currentTarget as HTMLSelectElement).value;
        const values = form.values;
        values[path] = id || null;
        const picked = interfaces.find((i) => i.id === id);
        if ('target' in values) values['target'] = picked ? picked.component : null;
        form.touch(path);
    }
</script>

{#if show === 'target'}
    <Field {label} required error={form.error(path)}>
        {#snippet control(c)}
            <input {...c} class="t-input" readonly value={chosen ? name(chosen) : pending} />
        {/snippet}
    </Field>
{:else}
    <Select {label} {options} {value} placeholder="—" required error={form.error(path)} onchange={choose} />
{/if}
