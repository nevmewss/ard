<script setup lang="ts">
const { brand } = useAppConfig()
const { state, show, close, goLogin } = useCabinet()
const { orders, plates, current, prize, gameShown } = useCabinetData()
const opened = ref<string[]>([])

function toggle(number: string) {
  opened.value = opened.value.includes(number)
    ? opened.value.filter(item => item !== number)
    : [...opened.value, number]
}
</script>

<template>
  <CabinetView1 v-if="state.screen !== 'orders'" />

  <div
    v-else
    class="cabinet-view4"
  >
    <div class="cabinet-view4-top">
      <header class="cabinet-view4-bar">
        <p class="cabinet-view4-bar__brand">{{ brand.name }}</p>
        <div class="cabinet-view4-bar-actions">
          <button
            type="button"
            class="cabinet-view4-bar__close"
            @click="close"
          >
            Закрити
          </button>
        </div>
      </header>

      <section class="cabinet-view4-profile">
        <div
          class="cabinet-view4-profile__avatar"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 24 24"
            width="34"
            height="34"
            fill="none"
            stroke="currentColor"
            stroke-width="1.4"
            stroke-linecap="round"
          >
            <circle
              cx="12"
              cy="8"
              r="4"
            />
            <path d="M4.5 20.5c.6-4 3.6-6 7.5-6s6.9 2 7.5 6" />
          </svg>
        </div>
        <div class="cabinet-view4-profile-who">
          <p
            v-if="state.authed && state.me?.name"
            class="cabinet-view4-profile-who__name top"
          >
            {{ state.me.name }}
          </p>
          <p class="cabinet-view4-profile-who__phone">
            {{ state.authed ? formatPhone(state.phone) : state.buyer?.name || 'Гість' }}
          </p>
          <p
            v-if="!state.authed"
            class="cabinet-view4-profile-who__name"
          >
            Показано щойно оформлене замовлення
          </p>
        </div>
        <dl class="cabinet-view4-stats">
          <div class="cabinet-view4-stats__item">
            <dt>{{ plates.ordersCount === 1 ? 'замовлення' : 'замовлень' }}</dt>
            <dd>{{ plates.ordersCount }}</dd>
          </div>
          <div class="cabinet-view4-stats__item">
            <dt>куплено</dt>
            <dd>{{ cabinetPrice(plates.spent) }}</dd>
          </div>
          <div class="cabinet-view4-stats__item">
            <dt>
              {{
                plates.gifts === 1 ? 'подарунок' : plates.gifts >= 2 && plates.gifts <= 4 ? 'подарунки' : 'подарунків'
              }}
            </dt>
            <dd>{{ plates.gifts }}</dd>
          </div>
          <div class="cabinet-view4-stats__item">
            <dt>загальна знижка</dt>
            <dd>{{ cabinetPrice(plates.totalDiscount) }}</dd>
          </div>
        </dl>
      </section>
    </div>

    <nav
      class="cabinet-view4-nav"
      role="tablist"
    >
      <h2 class="cabinet-view4-nav__title">Кабінет</h2>
      <template v-if="state.authed">
        <button
          type="button"
          role="tab"
          :class="['cabinet-view4-nav__item', { active: state.tab === 'orders' }]"
          :aria-selected="state.tab === 'orders'"
          @click="state.tab = 'orders'"
        >
          Замовлення
        </button>
        <button
          v-if="gameShown"
          type="button"
          class="cabinet-view4-nav__gift"
          @click="state.tab = 'game'"
        >
          Персональний подарунок
        </button>
      </template>
    </nav>

    <main class="cabinet-view4-page">
      <p
        v-if="!state.authed"
        class="cabinet-view4-guest"
      >
        Показано тільки щойно оформлене замовлення.
        <button
          type="button"
          class="cabinet-view4-guest__link"
          @click="goLogin"
        >
          Увійти за номером телефону
        </button>
      </p>

      <p
        v-if="state.authed && !state.me"
        class="cabinet-view4-guest"
      >
        {{ state.loadError ? 'Не вдалося завантажити замовлення. Спробуйте пізніше.' : 'Завантаження...' }}
        <button
          v-if="state.loadError"
          type="button"
          class="cabinet-view4-guest__link"
          @click="show"
        >
          Ще раз
        </button>
      </p>

      <section
        v-if="gameShown && state.tab === 'game'"
        class="cabinet-view4-game"
      >
        <CabinetGame />
      </section>

      <template v-else>
        <div
          v-if="prize"
          class="cabinet-view4-prize"
        >
          <span class="cabinet-view4-prize__name">Бонус</span>
          <span>Пробник {{ prize }} мл за 1 грн - додамо до наступного замовлення</span>
        </div>

        <section
          v-if="current"
          class="cabinet-view4-current"
        >
          <p class="cabinet-view4-current__label">Поточне замовлення</p>
          <div class="cabinet-view4-current-head">
            <p
              v-if="current.number"
              class="cabinet-view4-current-head__number"
            >
              {{ current.number }}
            </p>
            <span :class="['cabinet-view4-current-head__status', current.status]">
              {{ current.statusLabel }}
            </span>
            <p class="cabinet-view4-current-head__date">{{ current.date }}</p>
          </div>
          <CabinetOrderBody :order="current" />
        </section>

        <CabinetEmpty />
        <ul class="cabinet-view4-orders">
          <li
            v-for="order in orders"
            :key="order.number"
            class="cabinet-view4-order"
          >
            <div
              class="cabinet-view4-order-main"
              @click="toggle(order.number)"
            >
              <p class="cabinet-view4-order-main__number">
                {{ order.number }}
                <em
                  v-if="order === state.fresh"
                  class="cabinet-view4-order-main__new"
                >
                  щойно
                </em>
              </p>
              <p class="cabinet-view4-order-main__sum">{{ cabinetPrice(order.total) }}</p>
              <p class="cabinet-view4-order-main__date">{{ order.date }}</p>
              <button
                type="button"
                :class="['cabinet-view4-order-main__more', { active: opened.includes(order.number) }]"
                :aria-expanded="opened.includes(order.number)"
              >
                Ознайомитись
                <svg
                  viewBox="0 0 10 10"
                  width="11"
                  height="11"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.6"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path d="M5 1.5v7M2 5.5l3 3 3-3" />
                </svg>
              </button>
              <p :class="['cabinet-view4-order-main__status', order.status]">{{ order.statusLabel }}</p>
            </div>
            <div
              v-if="opened.includes(order.number)"
              class="cabinet-view4-order__body"
            >
              <CabinetOrderBody :order="order" />
            </div>
          </li>
        </ul>
      </template>
    </main>
  </div>
</template>

<style scoped>
.cabinet-view4 {
  position: fixed;
  inset: 0;
  z-index: 380;
  overflow-y: auto;
  background: var(--cabinet-bg);
  color: var(--color-text);
}

.cabinet-view4-top {
  background: var(--cabinet-top-bg);
  border-bottom: 1px solid var(--cabinet-plate-line);
  color: var(--cabinet-top-text);
}

.cabinet-view4-bar,
.cabinet-view4-profile,
.cabinet-view4-nav,
.cabinet-view4-page {
  max-width: 980px;
  margin: 0 auto;
}

.cabinet-view4-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 14px 0;
}

.cabinet-view4-bar-actions {
  display: flex;
  gap: 8px;
}

.cabinet-view4-bar__brand {
  margin: 0;
  padding: 8px 0;
  background: var(--cabinet-brand-line) left bottom / 42% 4px no-repeat;
  color: var(--cabinet-brand-color);
  font-family: var(--cabinet-brand-font);
  font-size: 20px;
  font-weight: var(--cabinet-brand-weight);
  letter-spacing: var(--cabinet-brand-spacing);
  line-height: 1;
}

.cabinet-view4-bar__close {
  min-height: 36px;
  padding: 0 16px;
  background: var(--cabinet-plate-bg);
  border: 1px solid var(--cabinet-plate-line);
  border-radius: 999px !important;
  color: var(--cabinet-top-text);
  font: 700 13px/1 var(--font-body);
  cursor: pointer;
}

.cabinet-view4-profile {
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr);
  align-items: center;
  gap: 12px;
  padding: 14px 14px 16px;
}

.cabinet-view4-profile__avatar {
  display: grid;
  place-items: center;
  width: 64px;
  height: 64px;
  background: var(--cabinet-avatar-bg);
  border-radius: 50% !important;
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--cabinet-cta-glow) 22%, transparent);
  color: var(--cabinet-avatar-text);
}

.cabinet-view4-profile-who__phone {
  margin: 0;
  font-size: clamp(20px, 6vw, 34px);
  font-weight: 800;
  line-height: 1.1;
  white-space: nowrap;
}

.cabinet-view4-profile-who__name {
  margin: 4px 0 0;
  color: var(--cabinet-top-muted);
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.cabinet-view4-profile-who__name.top {
  margin: 0 0 4px;
}

.cabinet-view4-stats {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
  margin: 4px 0 0;
}

.cabinet-view4-stats__item {
  display: flex;
  flex-direction: column-reverse;
  justify-content: flex-end;
  padding: 9px 8px;
  background: var(--cabinet-plate-bg);
  border: 1px solid var(--cabinet-plate-line);
  border-radius: var(--cabinet-plate-radius) !important;
  box-shadow: var(--cabinet-plate-shadow);
}

.cabinet-view4-stats__item dd {
  margin: 0;
  font-size: 15px;
  font-weight: 800;
  line-height: 1.1;
  white-space: nowrap;
}

.cabinet-view4-stats__item dt {
  margin-top: 2px;
  color: var(--cabinet-top-muted);
  font-size: 10px;
  line-height: 1.2;
}

.cabinet-view4-nav {
  display: flex;
  align-items: center;
  gap: 16px;
  min-height: 60px;
  padding: 0 14px;
  border-bottom: 1px solid var(--color-line-strong);
}

.cabinet-view4-nav__title {
  margin: 0;
  font-size: 15px;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.cabinet-view4-nav__item {
  align-self: stretch;
  padding: 0;
  background: none;
  border: 0;
  border-bottom: 3px solid transparent;
  color: var(--color-text-muted);
  font: 700 14px/1 var(--font-body);
  cursor: pointer;
}

.cabinet-view4-nav__item.active {
  border-bottom-color: var(--cabinet-mark);
  color: var(--color-text);
}

.cabinet-view4-nav__gift {
  min-height: 44px;
  margin-left: auto;
  padding: 6px 16px;
  background: var(--cabinet-cta-bg);
  border: 1px solid var(--cabinet-cta-line);
  border-radius: var(--cabinet-cta-radius) !important;
  box-shadow: 0 6px 14px -6px color-mix(in srgb, var(--cabinet-cta-glow) 55%, transparent);
  color: var(--cabinet-cta-text);
  font: 800 12px/1.15 var(--font-body);
  text-transform: uppercase;
  cursor: pointer;
  animation: cabinet-view4-blink 1.2s ease-in-out infinite;
}

@keyframes cabinet-view4-blink {
  0%,
  100% {
    box-shadow: 0 0 0 0 color-mix(in srgb, var(--cabinet-cta-glow) 70%, transparent);
    filter: none;
    transform: scale(1);
  }

  50% {
    box-shadow: 0 0 0 12px transparent;
    filter: brightness(1.3);
    transform: scale(1.06);
  }
}

@media (prefers-reduced-motion: reduce) {
  .cabinet-view4-nav__gift {
    animation: none;
  }
}

.cabinet-view4-page {
  padding: 18px 14px 90px;
}

.cabinet-view4-guest {
  margin: 0 0 12px;
  color: var(--color-text-muted);
  font-size: 14px;
}

.cabinet-view4-guest__link {
  margin-left: 6px;
  padding: 0;
  background: none;
  border: 0;
  color: var(--cabinet-mark);
  font: 700 14px/1.3 var(--font-body);
  cursor: pointer;
}

.cabinet-view4-game {
  max-width: 460px;
  margin: 0 auto;
}

.cabinet-view4-prize {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  margin-bottom: 26px;
  padding: 10px 12px;
  background: color-mix(in srgb, var(--cabinet-frame) 12%, var(--color-bg));
  border: 1px solid color-mix(in srgb, var(--cabinet-frame) 35%, transparent);
  border-radius: var(--radius-sm) !important;
  font-size: 14px;
}

.cabinet-view4-prize__name {
  color: var(--cabinet-mark);
  font-weight: 800;
}

.cabinet-view4-current {
  position: relative;
  display: grid;
  gap: 12px;
  margin: 12px 0 22px;
  padding: 22px 14px 14px;
  background: var(--color-bg);
  border: 2px solid var(--cabinet-frame);
  border-radius: var(--cabinet-plate-radius) !important;
}

.cabinet-view4-current__label {
  position: absolute;
  top: -11px;
  left: 14px;
  margin: 0;
  padding: 4px 10px;
  background: var(--cabinet-frame);
  border-radius: 999px !important;
  color: var(--cabinet-frame-text);
  font-size: 11px;
  line-height: 1;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.cabinet-view4-current-head {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 2px 12px;
}

.cabinet-view4-current-head__number {
  margin: 0;
  font-size: 18px;
  font-weight: 800;
}

.cabinet-view4-current-head__date {
  grid-row: 2;
  margin: 0;
  color: var(--color-text-muted);
  font-size: 13px;
}

.cabinet-view4-current-head__status {
  font-size: 14px;
  font-weight: 600;
}

.cabinet-view4-order-main__status::before,
.cabinet-view4-current-head__status::before {
  display: inline-block;
  width: 8px;
  height: 8px;
  margin-right: 6px;
  background: var(--color-text-muted);
  border-radius: 50% !important;
  content: '';
}

.cabinet-view4-order-main__status.new::before,
.cabinet-view4-current-head__status.new::before {
  background: var(--cabinet-mark);
}

.cabinet-view4-order-main__status.confirmed::before,
.cabinet-view4-current-head__status.confirmed::before {
  background: #2a62d6;
}

.cabinet-view4-order-main__status.shipped::before,
.cabinet-view4-current-head__status.shipped::before {
  background: #7a3fd0;
}

.cabinet-view4-order-main__status.received::before,
.cabinet-view4-current-head__status.received::before {
  background: #19a64a;
}

.cabinet-view4-order-main__status.cancelled::before,
.cabinet-view4-current-head__status.cancelled::before {
  background: #aaa4ae;
}

.cabinet-view4-orders {
  margin: 0;
  padding: 0;
  list-style: none;
}

.cabinet-view4-order {
  border-top: 1px solid var(--color-line-strong);
}

.cabinet-view4-order:last-child {
  border-bottom: 1px solid var(--color-line-strong);
}

.cabinet-view4-order-main {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 4px 12px;
  padding: 10px 0;
  cursor: pointer;
}

.cabinet-view4-order-main p {
  margin: 0;
}

.cabinet-view4-order-main__number {
  font-weight: 800;
}

.cabinet-view4-order-main__new {
  margin-left: 6px;
  padding: 2px 8px;
  background: var(--cabinet-frame);
  border-radius: 999px !important;
  color: var(--cabinet-frame-text);
  font-size: 11px;
  font-style: normal;
  font-weight: 700;
}

.cabinet-view4-order-main__sum {
  grid-column: 2;
  font-weight: 800;
  text-align: right;
}

.cabinet-view4-order-main__date {
  grid-row: 2;
  color: var(--color-text-muted);
  font-size: 12px;
  white-space: nowrap;
}

.cabinet-view4-order-main__more {
  display: inline-flex;
  grid-column: 2;
  grid-row: 3;
  justify-self: end;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  background: none;
  border: 1px solid var(--cabinet-mark);
  border-radius: 999px !important;
  color: var(--cabinet-mark);
  font: 800 10px/1.2 var(--font-body);
  text-transform: uppercase;
  white-space: nowrap;
  cursor: pointer;
}

.cabinet-view4-order-main__more svg {
  transition: transform 0.2s ease;
}

.cabinet-view4-order-main__more.active svg {
  transform: rotate(180deg);
}

.cabinet-view4-order-main__status {
  grid-column: 2;
  grid-row: 2;
  font-size: 13px;
  font-weight: 600;
  text-align: right;
  white-space: nowrap;
}

.cabinet-view4-order__body {
  padding: 4px 0 14px;
}

@media (min-width: 720px) {
  .cabinet-view4-bar,
  .cabinet-view4-profile,
  .cabinet-view4-nav,
  .cabinet-view4-page {
    padding-right: 24px;
    padding-left: 24px;
  }

  .cabinet-view4-stats__item dd {
    font-size: 20px;
  }

  .cabinet-view4-stats__item dt {
    font-size: 12px;
  }

  .cabinet-view4-order-main__date {
    font-size: 14px;
  }

  .cabinet-view4-order-main__more {
    padding: 5px 12px;
    font-size: 13px;
  }
}
</style>
