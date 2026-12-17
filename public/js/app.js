import { store, loadTrackers } from './store.js';
import TodayView from './components/TodayView.js';
import InsightsView from './components/InsightsView.js';
import TrackersView from './components/TrackersView.js';
import { TrackerChart, ActivityHeatmap, TrackerSparkline } from './components/charts.js';

const { createApp, ref, onMounted } = Vue;

const App = {
  name: 'App',
  components: { TodayView, InsightsView, TrackersView, TrackerChart, ActivityHeatmap, TrackerSparkline },
  setup() {
    const tab = ref('today');
    const theme = ref(document.documentElement.classList.contains('dark') ? 'dark' : 'light');
    const tabs = [
      { id: 'today', label: 'Today' },
      { id: 'insights', label: 'Insights' },
      { id: 'trackers', label: 'Trackers' },
    ];

    function setTab(next) {
      tab.value = next;
    }

    function toggleTheme() {
      theme.value = theme.value === 'dark' ? 'light' : 'dark';
      document.documentElement.classList.toggle('dark', theme.value === 'dark');
      document.body.classList.toggle('dark', theme.value === 'dark');
      try {
        localStorage.setItem('daytick-theme', theme.value);
      } catch (error) {
        // Persisting the preference is optional.
      }
    }

    onMounted(() => {
      loadTrackers();
    });

    return { store, tab, tabs, theme, setTab, toggleTheme };
  },
  template: `
    <div class="min-h-screen bg-parchment text-ink dark:bg-black dark:text-white">
      <header class="sticky top-0 z-40 border-b border-black/[0.08] bg-parchment/80 backdrop-blur-xl backdrop-saturate-150 dark:border-white/10 dark:bg-[#1d1d1f]/80">
        <div class="mx-auto flex h-14 max-w-[1080px] items-center justify-between gap-3 px-5">
          <div class="flex items-center gap-2.5">
            <span class="flex h-7 w-7 items-center justify-center rounded-[8px] bg-primary text-white" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3.5 2" />
              </svg>
            </span>
            <span class="text-[17px] font-semibold leading-none tracking-[-0.374px] text-ink dark:text-white">Daytick</span>
          </div>

          <nav class="hidden items-center gap-0.5 rounded-full bg-black/5 p-1 sm:inline-flex dark:bg-white/10" aria-label="Primary">
            <button
              v-for="item in tabs"
              :key="item.id"
              type="button"
              class="inline-flex h-8 items-center justify-center rounded-full px-4 text-[14px] leading-none tracking-[-0.224px] transition-colors"
              :class="tab === item.id ? 'bg-white font-semibold text-ink dark:bg-[#272729] dark:text-white' : 'text-ink-muted hover:text-ink dark:text-[#cccccc] dark:hover:text-white'"
              @click="setTab(item.id)"
            >{{ item.label }}</button>
          </nav>

          <button
            type="button"
            class="inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/5 text-ink transition-transform active:scale-95 dark:bg-white/10 dark:text-white"
            :aria-label="theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'"
            @click="toggleTheme"
          >
            <svg v-if="theme === 'dark'" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
            </svg>
            <svg v-else width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
          </button>
        </div>
      </header>

      <main class="mx-auto max-w-[1080px] px-5 pb-32 pt-8 sm:pb-24">
        <TodayView v-if="tab === 'today'" @navigate="setTab" />
        <InsightsView v-else-if="tab === 'insights'" />
        <TrackersView v-else-if="tab === 'trackers'" />
      </main>

      <nav
        class="fixed bottom-4 left-4 right-4 z-40 flex items-center gap-1 rounded-full border border-black/[0.08] bg-white/85 p-1.5 backdrop-blur-xl backdrop-saturate-150 sm:hidden dark:border-white/10 dark:bg-[#1d1d1f]/85"
        aria-label="Primary mobile"
      >
        <button
          v-for="item in tabs"
          :key="item.id"
          type="button"
          class="inline-flex h-10 flex-1 items-center justify-center rounded-full text-[14px] leading-none tracking-[-0.224px] transition-colors"
          :class="tab === item.id ? 'bg-primary font-semibold text-white' : 'text-ink-muted dark:text-[#cccccc]'"
          @click="setTab(item.id)"
        >{{ item.label }}</button>
      </nav>

      <div
        v-if="store.toast"
        class="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full px-5 py-2.5 text-[14px] font-semibold text-white backdrop-blur-xl sm:bottom-7"
        :class="store.toast.type === 'error' ? 'bg-[#b3261e]/95' : 'bg-ink/90 dark:bg-white/15'"
      >
        {{ store.toast.message }}
      </div>
    </div>
  `,
};

createApp(App).mount('#app');
