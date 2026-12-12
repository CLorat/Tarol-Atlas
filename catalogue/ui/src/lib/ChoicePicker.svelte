<!--
  @component
  A site in a form (D-24): a host's site (AssignHostSite) and both ends of a site connection (AddSiteConnection's `site` and
  `peer`). It offers the open sites, each named with its kind and location (`Frankfurt DC · Data centre · Frankfurt am Main`),
  as HostPicker does for hosts. A closed site is not offered: the model refuses it (`Host.SiteClosed`,
  `SiteConnection.SiteClosed`); ScreenApp's default picker offers every site (Tarol-Svelte 30, docs/upstream-suggestions.md).
  A field error (`SameSite` at `peer`) comes as its code and is shown as its text.
-->
<script lang="ts">
    import type { Form } from '@clorat/tarol-svelte';
    import { getMessages, Select } from '@clorat/tarol-design';
    import type { SiteRow } from './network';

    interface Props {
        form: Form<Record<string, unknown>, unknown>;
        /** The input's path (`site`, `peer`). */
        path: string;
        label: string;
        /** Every site, as the Sites list computes it. */
        sites: readonly SiteRow[];
        /** A site's kind as the app names it. */
        kindText: (kind: string) => string;
    }

    const { form, path, label, sites, kindText }: Props = $props();

    const options = $derived(
        sites
            .filter((s) => s.state === 'Active')
            .map((s) => ({
                value: s.id,
                label: [s.name, kindText(s.kind), s.location].filter((p) => p !== '').join(' · '),
            }))
            .sort((a, b) => a.label.localeCompare(b.label, 'en')),
    );
    const value = $derived(typeof form.values[path] === 'string' ? form.values[path] : null);
    // a field error arrives as its code (`SiteConnection.SameSite`); the model's messages name it
    const t = getMessages();
    const error = $derived(form.error(path));

    $effect(() => form.register(path));

    function choose(e: Event): void {
        form.values[path] = (e.currentTarget as HTMLSelectElement).value || null;
        form.touch(path);
    }
</script>

<Select {label} {options} {value} placeholder="—" required error={error ? t(error) : undefined} onchange={choose} />
