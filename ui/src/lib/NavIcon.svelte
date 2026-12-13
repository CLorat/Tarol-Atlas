<!--
  A menu icon: a 24×24 outline drawn in the link's colour (AppShell sizes an svg in a navigation link to 1.25em), taken over
  from legacy/v1. Decorative: the link's text names it, so it is hidden from assistive technology.
-->
<script lang="ts" module>
    /** The icons, by the screen (SitesScreen) or the app's own page (overview) they stand before. */
    const paths = {
        overview: 'M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10',
        landscape: 'M3 5h18v4H3zM3 10.5h4l2 2-2 2H3zM10 10.5h4l2 2-2 2h-4l2-2zM17 10.5h4v4h-4l2-2zM3 16h18v4H3z',
        BusinessAreasScreen: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
        ProcessesScreen: 'M3 7h6l3 5-3 5H3l3-5zM12 7h6l3 5-3 5h-6l3-5z',
        IssuesScreen: 'M12 3l9.5 17h-19zM12 10v4.5M12 17.5v.01',
        OrganisationScreen: 'M4 21V5l8-2v18M12 9h8v12M3 21h18M7.5 8h1M7.5 12h1M7.5 16h1M15.5 13h1M15.5 17h1',
        SitesScreen:
            'M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 1 1 13 0c0 5.4-6.5 11-6.5 11ZM9.5 10a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0',
        TeamsScreen:
            'M9 8a3 3 0 1 0 6 0 3 3 0 1 0-6 0M3 20c0-3.3 2.7-5.5 6-5.5h6c3.3 0 6 2.2 6 5.5M4 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0M16 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
        PeopleScreen: 'M9 8a3 3 0 1 0 6 0 3 3 0 1 0-6 0M5 20c0-3.3 3.1-6 7-6s7 2.7 7 6',
    } as const;

    export type IconName = keyof typeof paths;
</script>

<script lang="ts">
    const { name }: { name: IconName } = $props();
</script>

<svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.75"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
>
    <path d={paths[name]} />
</svg>
