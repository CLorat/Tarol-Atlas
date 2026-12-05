<!-- @component A risk rating (low … critical). -->
<script lang="ts">
    import { readable } from './contrast';
    import type { RiskLevel } from '../model/types';
    import { RISK_COLOR } from './governance';

    let { level }: { level: RiskLevel } = $props();
</script>

<span
    class="pill risk-pill"
    style:background={readable(RISK_COLOR[level])}
    style:border-color={RISK_COLOR[level]}
    title="risk rating: {level}"
>
    {level}
</span>
