<!--
  @component
  "What is affected?" (D-46): a link to the impact page for some starting items or a list's rows shown. A real link (it can
  be opened in a new tab or copied); clicked, it moves without reloading the app: the query holds the starts, the hash the
  route.
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { impactQuery, type Start } from '../impact';

    interface Props {
        /** The items to start from. */
        starts?: readonly Start[];
        /** Or the whole query (a list's state with `show=impact`). */
        query?: string;
        /** The link's text; default "What is affected?". */
        label?: string;
    }
    const { starts = [], query, label }: Props = $props();
    const t = getMessages();
    const search = $derived(query ?? impactQuery(starts));

    function open(e: MouseEvent): void {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        history.pushState(history.state, '', `${location.pathname}${search}#/impact`);
        // the routers listen to the hash; a page already at #/impact reads the query again
        if (location.hash === '#/impact') dispatchEvent(new HashChangeEvent('hashchange'));
        else location.hash = '#/impact';
        window.scrollTo(0, 0);
    }
</script>

<a class="impact-link" href="{search}#/impact" onclick={open}>{label ?? t('impact.open')}</a>
