export default defineAppConfig({
  ui: {
    colors: {
      primary: 'green',
      neutral: 'slate',
    },
    tabs: {
      defaultVariants: {
        variant: 'link',
      },
    },
    select: {
      slots: {
        content: 'w-max min-w-(--reka-select-trigger-width) max-w-[min(32rem,90vw)]',
        itemLabel: 'text-clip whitespace-nowrap',
      },
    },
    selectMenu: {
      slots: {
        content: 'w-max min-w-(--reka-combobox-trigger-width) max-w-[min(32rem,90vw)]',
        itemLabel: 'text-clip whitespace-nowrap',
      },
    },
    inputMenu: {
      slots: {
        content: 'w-max min-w-(--reka-combobox-trigger-width) max-w-[min(40rem,90vw)]',
        itemLabel: 'text-clip whitespace-nowrap',
      },
    },
    button: {
      variants: {
        size: {
          md: {
            base: 'px-3 py-2 text-sm gap-1.5',
          },
        },
      },
    },
  },
})
