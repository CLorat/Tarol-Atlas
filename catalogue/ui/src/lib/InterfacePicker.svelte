<!--
  @component
  A link's `interface` in the model's forms (AddLink, ChangeLink, RemoveLink): a choice of the active interfaces, each
  named with its component (or device, D-63) and what it offers (`ERP/erp-db:sql · Oracle Net 1521/TCP`). ScreenApp's default picker names
  a row by one column of its list, the bare name (`https`), which a person can't tell apart (Tarol-Svelte 11,
  docs/upstream-suggestions.md). AddLink takes its target from the interface (the model), so there is nothing else to set.
-->
<script lang="ts">
    import type { Form } from '@clorat/tarol-svelte';
    import { Select } from '@clorat/tarol-design';
    import type { InterfacesRow } from './api';
    import { offers } from './map/context';

    interface Props {
        form: Form<Record<string, unknown>, unknown>;
        /** The input's path (`interface`). */
        path: string;
        label: string;
        /** Every interface of the landscape, with its component's and system's names (the Interfaces list). */
        interfaces: readonly InterfacesRow[];
    }

    const { form, path, label, interfaces }: Props = $props();

    const options = $derived(
        interfaces
            .filter((i) => i.state === 'Active')
            .map((i) => ({
                value: i.id,
                label: `${i.device ? (i.deviceName ?? '') : `${i.systemName ?? ''}/${i.componentName ?? ''}`}:${i.name} · ${offers(i)}`,
            }))
            .sort((a, b) => a.label.localeCompare(b.label, 'en')),
    );
    const value = $derived(typeof form.values[path] === 'string' ? form.values[path] : null);

    $effect(() => form.register(path));

    function choose(e: Event): void {
        form.values[path] = (e.currentTarget as HTMLSelectElement).value || null;
        form.touch(path);
    }
</script>

<Select {label} {options} {value} placeholder="—" required error={form.error(path)} onchange={choose} />
