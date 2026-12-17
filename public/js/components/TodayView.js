import { api } from '../api.js';
import { store, notify } from '../store.js';
import TrackerControl from './TrackerControl.js';
import {
  todayString,
  addDays,
  formatDateLong,
  trackerEmoji,
  hasValue,
} from '../utils.js';

const { ref, computed, watch, onMounted } = Vue;

export default {
  name: 'TodayView',
  components: { TrackerControl },
  emits: ['navigate'],
  setup(props, { emit }) {
    const date = ref(todayString());
    const daily = ref({ date: date.value, entries: {} });
    const loading = ref(true);
    const saveQueues = new Map();

    const isToday = computed(() => date.value === todayString());
    const dateLabel = computed(() => formatDateLong(date.value));

    const groupedTrackers = computed(() => {
      const groups = new Map();
      for (const tracker of store.trackers) {
        const category = tracker.category || 'General';
        if (!groups.has(category)) groups.set(category, []);
        groups.get(category).push(tracker);
      }
      return Array.from(groups, ([name, trackers]) => ({ name, trackers }));
    });

    const completedCount = computed(
      () => store.trackers.filter((tracker) => hasValue(daily.value.entries[tracker.id])).length,
    );
    const totalCount = computed(() => store.trackers.length);
    const progressPercent = computed(() =>
      totalCount.value === 0 ? 0 : Math.round((completedCount.value / totalCount.value) * 100),
    );

    async function loadDaily(targetDate) {
      loading.value = true;
      try {
        const record = await api.getDaily(targetDate);
        if (date.value === targetDate) {
          daily.value = { date: record.date, entries: record.entries || {} };
        }
      } catch (error) {
        notify(error.message, 'error');
      } finally {
        if (date.value === targetDate) loading.value = false;
      }
    }

    function applyEntry(trackerId, value) {
      if (hasValue(value)) {
        daily.value.entries[trackerId] = value;
      } else {
        delete daily.value.entries[trackerId];
      }
    }

    function handleSave(tracker, value) {
      const trackerId = tracker.id;
      const targetDate = date.value;
      const previous = daily.value.entries[trackerId];

      applyEntry(trackerId, value);

      const save = async () => {
        try {
          if (hasValue(value)) {
            await api.setEntry(targetDate, trackerId, value);
          } else {
            await api.deleteEntry(targetDate, trackerId);
          }
        } catch (error) {
          if (date.value === targetDate) {
            applyEntry(trackerId, previous);
          }
          notify(error.message, 'error');
        }
      };

      const previousTask = saveQueues.get(trackerId) || Promise.resolve();
      saveQueues.set(trackerId, previousTask.then(save, save));
    }

    function goToPreviousDay() {
      date.value = addDays(date.value, -1);
    }

    function goToNextDay() {
      date.value = addDays(date.value, 1);
    }

    function goToToday() {
      date.value = todayString();
    }

    watch(date, (value) => {
      loadDaily(value);
    });

    onMounted(() => {
      loadDaily(date.value);
    });

    return {
      date,
      daily,
      loading,
      isToday,
      dateLabel,
      groupedTrackers,
      completedCount,
      totalCount,
      progressPercent,
      store,
      handleSave,
      goToPreviousDay,
      goToNextDay,
      goToToday,
      trackerEmoji,
      hasValue,
    };
  },
  template: `
    <div>
      <div class="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-[40px] font-semibold leading-[1.1] tracking-[-0.28px] text-ink dark:text-white">Today</h1>
          <p class="mt-1 text-[17px] leading-[1.47] tracking-[-0.374px] text-ink-muted dark:text-[#cccccc]">{{ dateLabel }}</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button
            class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/5 text-xl leading-none text-ink transition-transform active:scale-95 dark:bg-white/10 dark:text-white"
            type="button"
            aria-label="Previous day"
            @click="goToPreviousDay"
          >‹</button>
          <input
            type="date"
            class="h-11 w-auto rounded-full border border-black/[0.08] bg-white px-4 text-[14px] tracking-[-0.224px] text-ink outline-none focus:border-primary-focus focus:ring-2 focus:ring-primary-focus/20 dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white dark:[color-scheme:dark]"
            :value="date"
            @change="date = $event.target.value || date"
          />
          <button
            class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/5 text-xl leading-none text-ink transition-transform active:scale-95 dark:bg-white/10 dark:text-white"
            type="button"
            aria-label="Next day"
            @click="goToNextDay"
          >›</button>
          <button
            v-if="!isToday"
            class="inline-flex h-11 items-center justify-center rounded-full border border-primary px-5 text-[15px] leading-none text-primary transition-transform active:scale-95 dark:border-primary-dark dark:text-primary-dark"
            type="button"
            @click="goToToday"
          >Today</button>
        </div>
      </div>

      <div
        v-if="store.trackersLoaded && totalCount > 0"
        class="rounded-[18px] border border-hairline bg-white px-6 py-8 text-ink sm:px-10 sm:py-10 dark:border-white/10 dark:bg-[#1d1d1f] dark:text-white"
      >
        <div class="flex flex-wrap items-end justify-between gap-2">
          <div>
            <div class="text-[14px] font-semibold leading-[1.29] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]">Daily progress</div>
            <div class="mt-1 text-[34px] font-semibold leading-[1.1] tracking-[-0.374px] text-ink dark:text-white">{{ progressPercent }}%</div>
          </div>
          <div class="text-[17px] leading-[1.47] tracking-[-0.374px] text-ink-muted dark:text-[#cccccc]">{{ completedCount }} of {{ totalCount }} logged</div>
        </div>
        <div class="mt-5 h-2 w-full overflow-hidden rounded-full bg-black/5 dark:bg-white/10">
          <div class="h-full rounded-full bg-primary transition-[width] duration-300 dark:bg-primary-dark" :style="{ width: progressPercent + '%' }"></div>
        </div>
      </div>

      <div v-if="loading || !store.trackersLoaded" class="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <div v-for="n in 6" :key="n" class="h-[180px] animate-pulse rounded-[18px] bg-black/5 dark:bg-white/10"></div>
      </div>

      <template v-else-if="totalCount === 0">
        <div class="mt-8 rounded-[18px] border border-hairline bg-white px-6 py-16 text-center dark:border-white/10 dark:bg-[#1d1d1f]">
          <h3 class="text-[28px] font-semibold leading-[1.14] tracking-[0.196px] text-ink dark:text-white">No trackers yet</h3>
          <p class="mt-2 text-[17px] leading-[1.47] tracking-[-0.374px] text-ink-muted dark:text-[#cccccc]">Create your first tracker to start collecting data.</p>
          <button
            class="mt-6 inline-flex h-11 items-center justify-center rounded-full bg-primary px-5 text-[17px] leading-none tracking-[-0.374px] text-white transition-transform active:scale-95"
            type="button"
            @click="$emit('navigate', 'trackers')"
          >Create tracker</button>
        </div>
      </template>

      <template v-else>
        <div v-for="group in groupedTrackers" :key="group.name">
          <div class="mb-3 ml-1 mt-10 text-[14px] font-semibold uppercase leading-[1.29] tracking-[0.06em] text-ink-muted dark:text-[#cccccc]">{{ group.name }}</div>
          <div class="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <div
              v-for="tracker in group.trackers"
              :key="tracker.id"
              class="flex flex-col gap-4 rounded-[18px] border bg-white p-6 transition-colors dark:bg-[#1d1d1f]"
              :class="hasValue(daily.entries[tracker.id]) ? 'border-primary/60 dark:border-primary-dark/60' : 'border-hairline dark:border-white/10'"
            >
              <div class="flex items-start gap-3">
                <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] bg-primary/10 text-[20px] dark:bg-primary-dark/15">{{ trackerEmoji(tracker) }}</div>
                <div class="min-w-0 flex-1">
                  <div class="text-[17px] font-semibold leading-[1.24] tracking-[-0.374px] text-ink dark:text-white">{{ tracker.name }}</div>
                  <div v-if="tracker.description" class="mt-0.5 text-[14px] leading-[1.43] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]">{{ tracker.description }}</div>
                </div>
                <div
                  v-if="hasValue(daily.entries[tracker.id])"
                  class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] text-white dark:bg-primary-dark dark:text-[#1d1d1f]"
                >✓</div>
              </div>
              <TrackerControl
                :tracker="tracker"
                :model-value="daily.entries[tracker.id]"
                @save="handleSave(tracker, $event)"
              />
            </div>
          </div>
        </div>
      </template>
    </div>
  `,
};
