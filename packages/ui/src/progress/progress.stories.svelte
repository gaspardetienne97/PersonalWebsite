<script module lang="ts">
  import { defineMeta } from "@storybook/addon-svelte-csf";
  import { Progress } from "./index";

  const { Story } = defineMeta({
    title: "UI/Progress",
    component: Progress,
  });
</script>

<Story name="Partway" asChild>
  <Progress class="max-w-sm" value={40} />
</Story>

<Story name="Done" asChild>
  <Progress class="max-w-sm" value={100} />
</Story>
