<script lang="ts">
  let { href, sign, name, about }: { href: string; sign: string; name: string; about: string } = $props();
</script>

<li><a {href}><span class="cf-tool-sign" class:long={sign.length > 3} aria-hidden="true">{sign}</span><span class="cf-tool-about"><strong>{name}</strong><span>{about}</span></span></a></li>
