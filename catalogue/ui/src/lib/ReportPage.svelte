<!--
  A report by its key (E-13, D-74). The app loads this page in a chunk of its own, with the report functions, so the
  reports cost the first load nothing (the bundle budget).
-->
<script lang="ts">
    import type { Translate } from '@clorat/tarol-design';
    import type { Snapshot } from './landscape';
    import type { ReportKind } from './report-kind';
    import {
        campaignReport,
        continuityReport,
        protectionReport,
        questionsReport,
        roadmapReport,
        systemSheet,
        type Report,
    } from './reports';
    import ReportView from './ReportView.svelte';

    interface Props {
        kind: ReportKind;
        /** A campaign's id for `review`, a system's for `system`. */
        id?: string;
        snapshot: Snapshot;
        today: string;
        t: Translate;
    }
    const { kind, id = '', snapshot, today, t }: Props = $props();

    const make: Record<ReportKind, () => Report | null> = {
        protection: () => protectionReport(snapshot, t),
        continuity: () => continuityReport(snapshot, t),
        review: () => campaignReport(snapshot, t, id, today),
        roadmap: () => roadmapReport(snapshot, t, today),
        questions: () => questionsReport(snapshot, t, today),
        system: () => systemSheet(snapshot, t, id),
    };
    const report = $derived(make[kind]());
</script>

{#if report}<ReportView {report} {today} {t} />{:else}<p>{t('report.empty')}</p>{/if}
