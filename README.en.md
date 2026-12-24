<div align="center">

# fluid-lucide

[简体中文](./README.md) | English

Add smooth transitions between [Lucide](https://lucide.dev) icons.

![fluid-lucide preview](https://github.com/user-attachments/assets/d249ef47-c8c1-402d-9ad9-2b93ce2665f4)

</div>

## Installation

```bash
pnpm add fluid-lucide
```

## Quick Start

### React

```tsx
import { Check, Copy } from "lucide";
import { FluidIcon } from "fluid-lucide/react";

export function CopyButton({ copied }: { copied: boolean }) {
  return (
    <FluidIcon
      icon={copied ? Check : Copy}
      className={copied ? "text-green-600 dark:text-green-400" : undefined}
      size={16}
    />
  );
}
```

### Vue 3

```vue
<script setup lang="ts">
import { Check, Copy } from "lucide";
import { FluidIcon } from "fluid-lucide/vue";

defineProps<{ copied: boolean }>();
</script>

<template>
  <FluidIcon
    :icon="copied ? Check : Copy"
    :class="copied ? 'text-green-600 dark:text-green-400' : undefined"
    :size="16"
  />
</template>
```

### Svelte 5

```svelte
<script lang="ts">
  import { Check, Copy } from "lucide";
  import { FluidIcon } from "fluid-lucide/svelte";

  let { copied }: { copied: boolean } = $props();
</script>

<FluidIcon
  icon={copied ? Check : Copy}
  class={copied ? "text-green-600 dark:text-green-400" : undefined}
  size={16}
/>
```

### SolidJS

```tsx
import { Check, Copy } from "lucide";
import { FluidIcon } from "fluid-lucide/solid";

export function CopyButton(props: { copied: boolean }) {
  return (
    <FluidIcon
      icon={props.copied ? Check : Copy}
      class={props.copied ? "text-green-600 dark:text-green-400" : undefined}
      size={16}
    />
  );
}
```

### Vanilla DOM

```ts
import { Check, Copy } from "lucide";
import { createFluidIcon } from "fluid-lucide";

const icon = createFluidIcon({ icon: Copy, size: 16 });
document.body.append(icon.element);

// Transitions automatically when updated
icon.update({ icon: Check, className: "text-green-600" });

// Clean up when unmounting
icon.destroy();
```

### Props (React / Vue / Svelte / Solid)

In addition to the props below, `FluidIcon` forwards all native `<svg>` attributes (except `children`):

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `icon` | `IconNode` | — | Lucide icon data (required) |
| `size` | `number` | `24` | Icon width and height in pixels |
| `color` | `string` | `"currentColor"` | Stroke color |
| `strokeWidth` | `number` | `2` | Stroke width |
| `absoluteStrokeWidth` | `boolean` | `false` | Keep stroke width independent of icon size |
| `duration` | `number` | — | Transition duration in seconds |
| `onTransitionEnd` | `() => void` | — | Callback fired when a transition finishes (`@transition-end` in Vue) |

## License

[MIT](./LICENSE)
