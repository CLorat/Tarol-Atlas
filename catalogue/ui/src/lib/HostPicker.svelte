<!--
  @component
  A component's `host` in AssignComponentHost's form (D-23): a choice of the active hosts, each named with its kind and
  operating system (`app-fra1-01 · Virtual machine · Ubuntu 24.04`), so two similar names can be told apart. A
  decommissioned host is not offered: the model refuses it (`Component.HostDecommissioned`). ScreenApp's default picker
  names a row by one column of its list and offers every host (Tarol-Svelte 30, docs/upstream-suggestions.md).
-->
<script lang="ts">
    import type { Form } from '@clorat/tarol-svelte';
    import { Select } from '@clorat/tarol-design';
    import type { HostRow } from './hosts';

    interface Props {
        form: Form<Record<string, unknown>, unknown>;
        /** The input's path (`host`). */
        path: string;
        label: string;
        /** Every host, as the Hosts list computes it. */
        hosts: readonly HostRow[];
        /** A host's kind as the app names it. */
        kindText: (kind: string) => string;
    }

    const { form, path, label, hosts, kindText }: Props = $props();

    const options = $derived(
        hosts
            .filter((h) => h.state === 'Active')
            .map((h) => ({
                value: h.id,
                label: [h.name, kindText(h.kind), `${h.os} ${h.osVersion}`.trim()].filter((p) => p !== '').join(' · '),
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
