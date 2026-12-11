<script lang="ts">
  import { isNegative, money } from '$lib/format';

  let { amount, currency, signed = false }: { amount: string | null | undefined; currency: string; signed?: boolean } = $props();
</script>

<span class="num" class:pos={signed && amount && !isNegative(amount) && !/^-?0*\.?0*$/.test(amount)}>{money(amount, currency, { signed })}</span>
