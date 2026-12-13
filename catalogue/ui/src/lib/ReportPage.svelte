<!--
  A report by its key (E-13, D-74). The app loads this page in a chunk of its own, with the report functions, so the
  reports cost the first load nothing (the bundle budget).
-->
<script lang="ts">
    import type { Translate } from '@clorat/tarol-design';
    import type { Snapshot } from './landscape';
    import { campaignReport, continuityReport, protectionReport, type Report } from './reports';
    import ReportView from './ReportView.svelte';

    interface Props {
        kind: 'protection' | 'continuity' | 'review';
        /** A campaign's id, for `review`. */
        id?: string;
        snapshot: Snapshot;
        today: string;
        t: Translate;
    }
    const { kind, id = '', snapshot, today, t }: Props = $props();

    const report: Report | null = $derived(
        kind === 'protection'
            ? protectionReport(snapshot, t)
            : kind === 'continuity'
              ? continuityReport(snapshot, t)
              : campaignReport(snapshot, t, id, today),
    );
</script>

{#if report}<ReportView {report} {today} {t} />{:else}<p>{t('report.empty')}</p>{/if}
