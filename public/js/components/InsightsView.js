import { api } from '../api.js';
import { store, notify } from '../store.js';
import {
  todayString,
  addDays,
  formatDateShort,
  formatWeekday,
  trackerEmoji,
  formatSummaryValue,
  formatEntryValue,
  formatNumber,
  TYPE_LABELS,
} from '../utils.js';

const { ref, computed, onMounted } = Vue;

export default {
  name: 'InsightsView',
  setup() {
    const stats = ref(null);
    const loading = ref(true);
    const selectedTrackerId = ref('');
    const trackerStats = ref(null);
    const trackerLoading = ref(false);
    const range = ref(14);

    const chartData = computed(() => {
      if (!trackerStats.value) return [];
      const tracker = trackerStats.value.tracker;
      const byDate = new Map(trackerStats.value.series.map((point) => [point.date, point]));
      const days = [];
      for (let offset = range.value - 1; offset >= 0; offset -= 1) {
        days.push(addDays(todayString(), -offset));
      }

      return days.map((date) => {
        const point = byDate.get(date);
        let value = 0;
        if (point) {
          if (['counter', 'number', 'rating', 'time-duration'].includes(tracker.type)) {
            value = Number(point.value) || 0;
          } else if (tracker.type === 'boolean') {
            value = point.raw ? 1 : 0;
          } else {
            value = 1;
          }
        }
        return { date, value, hasData: Boolean(point) };
      });
    });

    const chartMax = computed(() => {
      const max = Math.max(...chartData.value.map((item) => item.value), 0);
      return max > 0 ? max : 1;
    });

    const activityMax = computed(() => {
      const days = stats.value?.recentDays || [];
      const max = Math.max(...days.map((day) => day.count), 0);
      return max > 0 ? max : 1;
    });

    const selectedSummary = computed(() => trackerStats.value?.summary || null);
    const selectedTracker = computed(() => trackerStats.value?.tracker || null);

    async function loadStats() {
      loading.value = true;
      try {
        stats.value = await api.getStats();
        const trackers = stats.value.trackers || [];
        const preferred =
          trackers.find((tracker) => tracker.dataPoints > 0) || trackers[0];
        if (preferred) {
          await selectTracker(preferred.trackerId);
        }
      } catch (error) {
        notify(error.message, 'error');
      } finally {
        loading.value = false;
      }
    }

    async function selectTracker(trackerId) {
      selectedTrackerId.value = trackerId;
      trackerLoading.value = true;
      try {
        trackerStats.value = await api.getTrackerStats(trackerId);
      } catch (error) {
        trackerStats.value = null;
        notify(error.message, 'error');
      } finally {
        trackerLoading.value = false;
      }
    }

    function setRange(nextRange) {
      range.value = nextRange;
      if (selectedTrackerId.value) {
        selectTracker(selectedTrackerId.value);
      }
    }

    function barHeight(value, max, hasData) {
      if (!hasData) return '3px';
      if (value <= 0) return '3px';
      return `${Math.max(5, Math.round((value / max) * 100))}%`;
    }

    function fullTracker(summary) {
      return store.trackers.find((tracker) => tracker.id === summary.trackerId) || summary;
    }

    onMounted(loadStats);

    return {
      stats,
      loading,
      selectedTrackerId,
      trackerStats,
      trackerLoading,
      range,
      chartData,
      chartMax,
      activityMax,
      selectedSummary,
      selectedTracker,
      setRange,
      selectTracker,
      barHeight,
      formatSummaryValue,
      fullTracker,
      formatEntryValue,
      formatNumber,
      formatDateShort,
      formatWeekday,
      trackerEmoji,
      TYPE_LABELS,
      addDays,
      todayString,
    };
  },
  template: `
    <div>
      <div class="mb-6">
        <h1 class="page-heading">Insights</h1>
        <p class="page-subtitle">Your trends and consistency at a glance</p>
      </div>

      <div v-if="loading" class="placeholder-grid">
        <div v-for="n in 4" :key="n" class="skeleton"></div>
      </div>

      <template v-else-if="stats">
        <div class="stat-grid">
          <div class="stat-card">
            <div class="stat-value">{{ stats.currentStreak }}</div>
            <div class="stat-label">Day streak</div>
          </div>
          <div class="stat-card">
            <div class="stat-value">{{ stats.dayCount }}</div>
            <div class="stat-label">Days logged</div>
          </div>
          <div class="stat-card">
            <div class="stat-value">{{ stats.entryCount }}</div>
            <div class="stat-label">Total entries</div>
          </div>
          <div class="stat-card">
            <div class="stat-value">{{ stats.longestStreak }}</div>
            <div class="stat-label">Longest streak</div>
          </div>
        </div>

        <div class="card card-pad mt-4">
          <div class="flex items-center justify-between mb-2">
            <span class="text-sm font-medium">Activity - last 14 days</span>
            <span class="text-xs" style="color: var(--text-tertiary)">trackers logged per day</span>
          </div>
          <div class="bar-chart" style="height: 110px;">
            <div v-for="day in stats.recentDays" :key="day.date" class="bar-col" :title="day.date + ': ' + day.count + ' logged'">
              <div
                class="bar"
                :class="{ empty: day.count === 0 }"
                :style="{ height: barHeight(day.count, activityMax, day.count > 0) }"
              ></div>
            </div>
          </div>
        </div>

        <div class="section-title">Trackers</div>
        <div v-if="stats.trackers.length === 0" class="card card-pad text-sm" style="color: var(--text-secondary)">
          No tracker data yet.
        </div>
        <div v-else class="card" style="overflow: hidden;">
          <button
            v-for="tracker in stats.trackers"
            :key="tracker.trackerId"
            type="button"
            class="manage-row w-full text-left"
            :style="{ background: selectedTrackerId === tracker.trackerId ? 'var(--accent-soft)' : 'transparent' }"
            @click="selectTracker(tracker.trackerId)"
          >
            <div class="tracker-icon">{{ trackerEmoji(tracker) }}</div>
            <div class="min-w-0 flex-1">
              <div class="tracker-title">{{ tracker.name }}</div>
              <div class="tracker-description">{{ tracker.dataPoints }} {{ tracker.dataPoints === 1 ? 'entry' : 'entries' }}</div>
            </div>
            <div class="text-right">
              <div class="font-semibold" style="font-variant-numeric: tabular-nums;">
                {{ formatSummaryValue(fullTracker(tracker), tracker) }}
              </div>
              <div class="text-xs" style="color: var(--text-tertiary)">{{ tracker.latest ? formatDateShort(tracker.latest.date) : 'No data' }}</div>
            </div>
          </button>
        </div>

        <div v-if="selectedTracker" class="card card-pad mt-4">
          <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div class="flex items-center gap-3">
              <div class="tracker-icon">{{ trackerEmoji(selectedTracker) }}</div>
              <div>
                <div class="tracker-title">{{ selectedTracker.name }}</div>
                <div class="tracker-description">{{ TYPE_LABELS[selectedTracker.type] }}</div>
              </div>
            </div>
            <div class="nav-segmented" style="position: static;">
              <button v-for="days in [7, 14, 30]" :key="days" type="button" :class="{ active: range === days }" @click="setRange(days)">
                {{ days }}d
              </button>
            </div>
          </div>

          <div v-if="trackerLoading" class="skeleton" style="height: 160px;"></div>

          <template v-else-if="selectedSummary">
            <div class="stat-grid mb-4">
              <div class="stat-card">
                <div class="stat-value" style="font-size: 22px;">{{ formatSummaryValue(selectedTracker, selectedSummary) }}</div>
                <div class="stat-label">{{ selectedTracker.type === 'counter' || selectedTracker.type === 'time-duration' ? 'Total' : 'Latest' }}</div>
              </div>
              <div v-if="selectedSummary.average !== undefined" class="stat-card">
                <div class="stat-value" style="font-size: 22px;">{{ formatNumber(selectedSummary.average) }}</div>
                <div class="stat-label">Average</div>
              </div>
              <div class="stat-card">
                <div class="stat-value" style="font-size: 22px;">{{ selectedSummary.dataPoints }}</div>
                <div class="stat-label">Data points</div>
              </div>
            </div>

            <div class="bar-chart">
              <div
                v-for="item in chartData"
                :key="item.date"
                class="bar-col"
                :title="item.date + ': ' + (item.hasData ? formatEntryValue(selectedTracker, item.value) : 'No entry')"
              >
                <div
                  class="bar"
                  :class="{ empty: !item.hasData || item.value === 0 }"
                  :style="{ height: barHeight(item.value, chartMax, item.hasData) }"
                ></div>
              </div>
            </div>
            <div class="flex justify-between text-xs mt-2" style="color: var(--text-tertiary)">
              <span>{{ formatDateShort(chartData[0]?.date || todayString()) }}</span>
              <span>Today</span>
            </div>
          </template>
        </div>
      </template>
    </div>
  `,
};
