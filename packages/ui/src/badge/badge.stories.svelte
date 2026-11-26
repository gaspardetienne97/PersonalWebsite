<script module lang="ts">
  import { defineMeta } from "@storybook/addon-svelte-csf";
  import { Badge } from "./index";

  const { Story } = defineMeta({
    title: "UI/Badge",
    component: Badge,
  });
</script>

<Story name="Variants" asChild>
  <div class="flex flex-wrap gap-2">
    <Badge>Due today</Badge>
    <Badge variant="secondary">Level 3</Badge>
    <Badge variant="outline">New</Badge>
    <Badge variant="destructive">Missed</Badge>
  </div>
</Story>
