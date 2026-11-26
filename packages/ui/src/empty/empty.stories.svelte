<script module lang="ts">
  import { defineMeta } from "@storybook/addon-svelte-csf";
  import { Button } from "../button/index";
  import { Empty } from "./index";

  const { Story } = defineMeta({
    title: "UI/Empty",
    component: Empty,
  });
</script>

<Story name="With action" asChild>
  <Empty title="No sessions yet" description="Play a drill and it shows up here.">
    <Button>Start practising</Button>
  </Empty>
</Story>
