<!--
  @component
  Beside a generated detail: "What is affected?" for an item that can be a start (D-46), its typed links as buttons and its
  pinned notes (D-47).
-->
<script lang="ts">
    import type { DocLink, NotesRow } from '../api';
    import ImpactLink from '../impact/ImpactLink.svelte';
    import LinkButtons from './LinkButtons.svelte';
    import NotesPanel from './NotesPanel.svelte';

    interface Props {
        /** The view shown. */
        view: Readonly<Record<string, unknown>>;
        /** The impact start kind; none: the item is no start. */
        kind?: string | undefined;
        notes: readonly NotesRow[];
        canEdit: boolean;
    }
    const { view, kind, notes, canEdit }: Props = $props();
    const id = $derived(String(view['id']));
    const links = $derived((view['documentation'] as readonly DocLink[] | undefined) ?? []);
</script>

<div class="item-aside">
    {#if kind}<p class="affected-link"><ImpactLink starts={[{ kind, id }]} /></p>{/if}
    <LinkButtons {links} />
    <NotesPanel about={id} {notes} {canEdit} />
</div>
