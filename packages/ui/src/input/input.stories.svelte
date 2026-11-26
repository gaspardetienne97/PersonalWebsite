<script module lang="ts">
  import { defineMeta } from "@storybook/addon-svelte-csf";
  import { Label } from "../label/index";
  import { Input } from "./index";

  const { Story } = defineMeta({
    title: "UI/Input",
    component: Input,
  });
</script>

<Story name="With label" asChild>
  <div class="grid max-w-xs gap-2">
    <Label for="tempo">Tempo</Label>
    <Input id="tempo" type="number" value="92" />
  </div>
</Story>

<Story name="Disabled" asChild>
  <Input class="max-w-xs" placeholder="Search songs" disabled />
</Story>
