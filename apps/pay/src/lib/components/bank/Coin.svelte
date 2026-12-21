<script lang="ts">
  import { isCrypto } from '$lib/bank';
  export let currency: string;
</script>

<span class="bk-coin" class:bk-coin--crypto={isCrypto(currency)} class:bk-coin--long={currency.length > 3} aria-hidden="true">{currency}</span>
