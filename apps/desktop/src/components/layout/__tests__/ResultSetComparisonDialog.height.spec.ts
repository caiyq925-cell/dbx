// @vitest-environment happy-dom
import { createApp, h, ref } from "vue";
import { createPinia } from "pinia";
import { expect, it, onTestFinished, vi } from "vitest";
import i18n from "@/i18n";
import { tabularResultItems } from "@/lib/tabs/tabPresentation";
import type { QueryResult } from "@/types/database";
import ResultSetComparisonDialog from "../ResultSetComparisonDialog.vue";

// Only the dialog chrome is under test: the panes need the query store, and the
// virtual scroller measures a real viewport that happy-dom does not have.
vi.mock("@/components/layout/ResultSetComparisonGrid.vue", () => ({ __esModule: true, default: () => null }));
vi.mock("vue-virtual-scroller", async () => {
  const { defineComponent, h } = await import("vue");
  return {
    RecycleScroller: defineComponent({
      props: { items: { type: Array, default: () => [] } },
      setup(props, { slots }) {
        return () =>
          h(
            "div",
            { class: "vue-recycle-scroller" },
            props.items.map((item) => slots.default?.({ item, active: true })),
          );
      },
    }),
  };
});

const page: QueryResult = {
  columns: ["id"],
  rows: [[1]],
  affected_rows: 0,
  execution_time_ms: 1,
  has_more: false,
};

function comparisonItems(count: number) {
  return tabularResultItems(Array.from({ length: count }, () => page)).map((item) => ({ ...item, incomplete: false }));
}

async function openDialog(count: number) {
  const open = ref(true);
  const app = createApp({
    render: () =>
      h(ResultSetComparisonDialog, {
        open: open.value,
        "onUpdate:open": (value: boolean) => (open.value = value),
        items: comparisonItems(count),
        tabId: "tab",
      }),
  })
    .use(createPinia())
    .use(i18n);
  const root = document.body.appendChild(document.createElement("div"));
  app.mount(root);
  onTestFinished(() => {
    app.unmount();
    root.remove();
  });
  await vi.waitFor(() => expect(document.querySelector('[data-slot="dialog-content"]')).not.toBeNull());
  return document.querySelector<HTMLElement>('[data-slot="dialog-content"]')!;
}

it.each([1, 2, 4])("caps the comparison dialog by height instead of fixing it for %i result(s), leaving no empty area (#18821)", async (count) => {
  const content = await openDialog(count);
  const classes = content.className.split(/\s+/);
  expect(classes).toContain("max-h-[min(45rem,calc(var(--dbx-viewport-height)-2rem))]");
  expect(classes.some((name) => name.startsWith("h-["))).toBe(false);
  // The scroller derives its height from the fixed pane size, which is what lets the cap fit the content.
  const panes = content.querySelectorAll("section");
  expect(panes).toHaveLength(count);
  expect(Array.from(panes).map((pane) => pane.style.height)).toEqual(Array(count).fill("264px"));
});
