// not 'nuxt/schema' - its CustomAppConfig does not reach AppConfigInput, which defineAppConfig checks against
declare module '@nuxt/schema' {
  interface CustomAppConfig {
    brand: {
      name: string
    }
    home: {
      blocks: { title: string; sections: string[]; more?: { label: string; hint: string } }[]
    }
    footer: {
      catalog: { title: string; section: string }[]
      info: { title: string; slug: string }[]
      copyright: string
    }
    search: { placeholder: string } & (
      { place: 'bottomMenu' | 'site' } | { place: 'bottomMenuPanel'; toggleLines: [string, string] }
    )
    bottomMenu: {
      sections: {
        section: string
        title: string
        volume: string
        marker?: 'women' | 'men' | 'unisex'
      }[]
    }
    catalog: {
      cleanTitles: boolean | 'withoutKind' | 'withNumber'
      sectionTitles: Record<string, string>
    }
    headerToast: {
      confetti: boolean
    }
    checkout?: { courier: boolean; paymentStep?: boolean; linePriceNote?: string }
    cartButton: { icon: 'bag' | 'basket' } | { emoji: string }
    scrollTop?: { label: string; target: string }
    cart: {
      prizeLabel: string
      // the name of the per-item fee row, "Спрей" when not set
      sprayLabel?: string
    }
    cabinet: {
      gameGroup: 1 | 2 | 3
    }
    certificate?: { text: string; note?: string; image: string }
    card: {
      description: { showLabel: string; hideLabel: string }
      important?: { title: string; items: string[] }
      // own blocks of some sections in place of `important` (EMILORA: gels have their own, perfumes the common one); the first block listing the section wins
      importantSections?: { sections: string[]; title: string; items: string[] }[]
      left: { label: string }
      ordered: { label: string }
      buy: { label: string }
      inCart?: { label: string }
    }
    searchPicker: {
      brandLabel: string
      noteLabel?: string
    }
    priceFilter?: { label: string }
    testerScents?: { label: string; options: string[] } // scent kinds a client can pick for test flasks, they go into the lead message
    liveChat?: {
      opening: { name: string; question: string; answer: string }[]
    }
    liveVisitors: {
      label: string
      unit: string
      jumps?: boolean // every step lands at least 100 away from the current value, anywhere in the range
    }
    seo: {
      title: string
      image: string
      descriptions: Record<string, string>
    }
  }
}

// without an export the file is a script, and the augmentation above silently does nothing
export {}
