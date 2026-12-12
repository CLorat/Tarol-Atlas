<!--
  @component
  A reference in a form chosen among the rows the command accepts, each named by several of its columns: a host's site and
  both ends of a site connection (open sites, `Frankfurt DC · Data centre · Frankfurt am Main`, D-24), a host's segment
  (active segments, `FRA DMZ · DMZ · VLAN 110`, D-25). What the model refuses is not offered (`Host.SiteClosed`,
  `Host.SegmentRetired`); ScreenApp's default picker offers every row, named by one column (Tarol-Svelte 30,
  docs/upstream-suggestions.md). A field error (`SameSite` at `peer`) comes as its code and is shown as its text
  (Tarol-Svelte 32).
-->
<script lang="ts">
    import type { Form } from '@clorat/tarol-svelte';
    import { getMessages, Select } from '@clorat/tarol-design';

    interface Props {
        form: Form<Record<string, unknown>, unknown>;
        /** The input's path (`site`, `peer`, `segment`). */
        path: string;
        label: string;
        /** The rows offered: their id and their name. */
        options: readonly { readonly value: string; readonly label: string }[];
    }

    const { form, path, label, options }: Props = $props();

    const sorted = $derived([...options].sort((a, b) => a.label.localeCompare(b.label, 'en')));
    const value = $derived(typeof form.values[path] === 'string' ? form.values[path] : null);
    const t = getMessages();
    const error = $derived(form.error(path));

    $effect(() => form.register(path));

    function choose(e: Event): void {
        form.values[path] = (e.currentTarget as HTMLSelectElement).value || null;
        form.touch(path);
    }
</script>

<Select
    {label}
    options={sorted}
    {value}
    placeholder="—"
    required
    error={error ? t(error) : undefined}
    onchange={choose}
/>
