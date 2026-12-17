import { store, loadTrackers } from './store.js';
import TodayView from './components/TodayView.js';
import InsightsView from './components/InsightsView.js';
import TrackersView from './components/TrackersView.js';

const { createApp, ref, onMounted } = Vue;

const App = {
  name: 'App',
  components: { TodayView, InsightsView, TrackersView },
  setup() {
    const tab = ref('today');
    const tabs = [
      { id: 'today', label: 'Today' },
      { id: 'insights', label: 'Insights' },
      { id: 'trackers', label: 'Trackers' },
    ];

    function setTab(next) {
      tab.value = next;
    }

    onMounted(() => {
      loadTrackers();
    });

    return { store, tab, tabs, setTab };
  },
  template: `
    <div class="app-shell">
      <header class="app-header">
        <div class="app-header-inner">
          <div class="brand">
            <div class="brand-mark" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3.5 2" />
              </svg>
            </div>
            Daytick
          </div>
          <nav class="nav-segmented" aria-label="Primary">
            <button
              v-for="item in tabs"
              :key="item.id"
              type="button"
              :class="{ active: tab === item.id }"
              @click="setTab(item.id)"
            >{{ item.label }}</button>
          </nav>
        </div>
      </header>

      <main class="app-main">
        <TodayView v-if="tab === 'today'" @navigate="setTab" />
        <InsightsView v-else-if="tab === 'insights'" />
        <TrackersView v-else-if="tab === 'trackers'" />
      </main>

      <transition name="fade">
        <div v-if="store.toast" class="toast" :class="{ error: store.toast.type === 'error' }">
          {{ store.toast.message }}
        </div>
      </transition>
    </div>
  `,
};

createApp(App).mount('#app');
