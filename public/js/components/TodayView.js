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
      <div class="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 class="page-heading">Today</h1>
          <p class="page-subtitle">{{ dateLabel }}</p>
        </div>
        <div class="flex items-center gap-2">
          <button class="icon-btn" type="button" aria-label="Previous day" @click="goToPreviousDay">‹</button>
          <input
            type="date"
            class="input"
            style="width: auto; padding: 7px 10px;"
            :value="date"
            @change="date = $event.target.value || date"
          />
          <button class="icon-btn" type="button" aria-label="Next day" @click="goToNextDay">›</button>
          <button v-if="!isToday" class="btn btn-secondary" type="button" @click="goToToday">Today</button>
        </div>
      </div>

      <div v-if="store.trackersLoaded && totalCount > 0" class="card card-pad mb-2">
        <div class="flex items-center justify-between mb-2">
          <span class="text-sm font-medium">Daily progress</span>
          <span class="text-sm" style="color: var(--text-secondary)">{{ completedCount }} of {{ totalCount }} logged</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" :style="{ width: progressPercent + '%' }"></div>
        </div>
      </div>

      <div v-if="loading || !store.trackersLoaded" class="placeholder-grid mt-5">
        <div v-for="n in 6" :key="n" class="skeleton"></div>
      </div>

      <template v-else-if="totalCount === 0">
        <div class="empty-state card mt-5">
          <h3>No trackers yet</h3>
          <p>Create your first tracker to start collecting data.</p>
          <button class="btn mt-3" type="button" @click="$emit('navigate', 'trackers')">Create tracker</button>
        </div>
      </template>

      <template v-else>
        <div v-for="group in groupedTrackers" :key="group.name">
          <div class="section-title">{{ group.name }}</div>
          <div class="tracker-grid">
            <div
              v-for="tracker in group.trackers"
              :key="tracker.id"
              class="tracker-card"
              :class="{ logged: hasValue(daily.entries[tracker.id]) }"
            >
              <div class="tracker-card-head">
                <div class="tracker-icon">{{ trackerEmoji(tracker) }}</div>
                <div class="min-w-0">
                  <div class="tracker-title">{{ tracker.name }}</div>
                  <div v-if="tracker.description" class="tracker-description">{{ tracker.description }}</div>
                </div>
                <div v-if="hasValue(daily.entries[tracker.id])" class="tracker-check">✓</div>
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
