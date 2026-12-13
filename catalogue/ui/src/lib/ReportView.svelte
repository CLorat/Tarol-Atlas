<!--
  One report (E-13, D-74): a clean page made to print or attach. On screen it sits in the app with "Print" and a CSV per
  table; printed, the app's menu, header and these buttons are gone (the shell has no print styles, Tarol-Svelte 40) and
  the tables run across pages with their headers repeated.
-->
<script lang="ts">
    import { Button, type Translate } from '@clorat/tarol-design';
    import { tableCsv, type Report, type ReportTable } from './reports';

    interface Props {
        report: Report;
        /** The day it shows the landscape as of. */
        today: string;
        t: Translate;
    }
    const { report, today, t }: Props = $props();

    function download(table: ReportTable): void {
        const url = URL.createObjectURL(new Blob(['\uFEFF', tableCsv(table)], { type: 'text/csv;charset=utf-8' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = `${table.key}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    }
</script>

<article class="report" aria-labelledby="report-title">
    <header>
        <p class="kicker">{t('report.kicker', { day: today })}</p>
        <h1 id="report-title">{report.title}</h1>
        <p class="lead">{report.lead}</p>
        <div class="tools">
            <a href="#/reports">{t('report.all')}</a>
            <Button
                variant="secondary"
                onclick={() => {
                    window.print();
                }}
            >
                {t('report.print')}
            </Button>
        </div>
    </header>
    <dl class="facts">
        {#each report.facts as f (f.label)}
            <div>
                <dt>{f.label}</dt>
                <dd>{f.value}</dd>
            </div>
        {/each}
    </dl>
    {#each report.tables as table (table.key)}
        <section aria-labelledby="{table.key}-title">
            <div class="table-head">
                <h2 id="{table.key}-title">{table.title}</h2>
                <span class="tools">
                    <Button
                        variant="secondary"
                        onclick={() => {
                            download(table);
                        }}
                        disabled={table.rows.length === 0}
                    >
                        {t('report.csv')}
                    </Button>
                </span>
            </div>
            {#if table.rows.length === 0}
                <p class="empty">{t('report.empty')}</p>
            {:else}
                <table aria-labelledby="{table.key}-title">
                    <thead>
                        <tr>
                            {#each table.headers as h, i (i)}
                                <th scope="col" class:num={table.numeric?.includes(i)}>{h}</th>
                            {/each}
                        </tr>
                    </thead>
                    <tbody>
                        {#each table.rows as row, r (r)}
                            <tr>
                                {#each row as cell, i (i)}
                                    {#if i === 0}
                                        <th scope="row">{cell}</th>
                                    {:else}
                                        <td class:num={table.numeric?.includes(i)}>{cell}</td>
                                    {/if}
                                {/each}
                            </tr>
                        {/each}
                    </tbody>
                </table>
            {/if}
        </section>
    {/each}
    {#each report.notes as note (note)}
        <p class="note">{note}</p>
    {/each}
</article>

<style>
    .report {
        display: grid;
        gap: var(--t-space-4);
        padding: var(--t-space-4);
        max-width: 72rem;
    }
    header {
        display: grid;
        gap: var(--t-space-2);
    }
    h1 {
        margin: 0;
        font-size: 1.5rem;
    }
    h2 {
        margin: 0;
        font-size: 1.1rem;
    }
    .kicker,
    .lead,
    .note,
    .empty {
        margin: 0;
        color: var(--t-color-fg-muted);
    }
    .tools {
        display: flex;
        gap: var(--t-space-3);
        align-items: center;
    }
    .facts {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
        gap: var(--t-space-3);
        margin: 0;
    }
    .facts div {
        border: 1px solid var(--t-color-border);
        border-radius: var(--t-radius-2);
        padding: var(--t-space-2) var(--t-space-3);
    }
    dt {
        color: var(--t-color-fg-muted);
        font-size: 0.875rem;
    }
    dd {
        margin: 0;
        font-size: 1.25rem;
        font-weight: 600;
    }
    section {
        display: grid;
        gap: var(--t-space-2);
    }
    .table-head {
        display: flex;
        flex-wrap: wrap;
        gap: var(--t-space-3);
        justify-content: space-between;
        align-items: center;
    }
    table {
        border-collapse: collapse;
        width: 100%;
        font-size: 0.875rem;
    }
    th,
    td {
        text-align: start;
        vertical-align: top;
        padding: var(--t-space-1) var(--t-space-2);
        border-bottom: 1px solid var(--t-color-border);
    }
    thead th {
        font-weight: 600;
    }
    tbody th {
        font-weight: 500;
    }
    .num {
        text-align: end;
        font-variant-numeric: tabular-nums;
    }
    @media print {
        /* the report alone: no menu, header, skip link or buttons */
        :global(.t-shell-header),
        :global(.t-shell-nav),
        :global(.t-skip),
        .tools {
            display: none !important;
        }
        :global(.t-shell),
        :global(.t-shell-main) {
            display: block !important;
            overflow: visible !important;
            height: auto !important;
        }
        .report {
            padding: 0;
            max-width: none;
        }
        thead {
            display: table-header-group;
        }
        tr {
            break-inside: avoid;
        }
        h2 {
            break-after: avoid;
        }
    }
</style>
