<div align="center">

# fluid-lucide

简体中文 | [English](./README.en.md)

给 [Lucide](https://lucide.dev) 图标之间的切换加入丝滑过渡效果。

![fluid-lucide preview](https://github.com/user-attachments/assets/d249ef47-c8c1-402d-9ad9-2b93ce2665f4)

</div>

## 安装

```bash
pnpm add fluid-lucide
```

## 快速开始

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

### 原生 DOM

```ts
import { Check, Copy } from "lucide";
import { createFluidIcon } from "fluid-lucide";

const icon = createFluidIcon({ icon: Copy, size: 16 });
document.body.append(icon.element);

// 切换图标时自动播放过渡动画
icon.update({ icon: Check, className: "text-green-600" });

// 卸载清理
icon.destroy();
```

### Props（React / Vue / Svelte / Solid）

除以下属性外，`FluidIcon` 透传所有原生 `<svg>` 属性（`children` 除外）：

| 属性 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `icon` | `IconNode` | — | Lucide 图标数据（必填） |
| `size` | `number` | `24` | 图标尺寸（px） |
| `color` | `string` | `"currentColor"` | 描边颜色 |
| `strokeWidth` | `number` | `2` | 描边粗细 |
| `absoluteStrokeWidth` | `boolean` | `false` | 按绝对像素保持描边粗细 |
| `duration` | `number` | — | 过渡时长（秒） |
| `onTransitionEnd` | `() => void` | — | 动画结束时的回调（Vue 中为 `@transition-end`） |

## License

[MIT](./LICENSE)
