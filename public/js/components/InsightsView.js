import { api } from '../api.js';
import { store, notify } from '../store.js';
import { TrackerChart, ActivityHeatmap, TrackerSparkline } from './charts.js';
import {
  todayString,
  addDays,
  formatDateShort,
  trackerEmoji,
  formatSummaryValue,
  formatEntryValue,
  formatNumber,
  TYPE_LABELS,
} from '../utils.js';

const { ref, computed, onMounted } = Vue;

export default {
  name: 'InsightsView',
  components: { TrackerChart, ActivityHeatmap, TrackerSparkline },
  setup() {
    const stats = ref(null);
    const loading = ref(true);
    const selectedTrackerId = ref('');
    const trackerStats = ref(null);
    const trackerLoading = ref(false);
    const range = ref(14);
    const query = ref('');
    let requestToken = 0;

    const filteredTrackers = computed(() => {
      const list = stats.value?.trackers || [];
      const term = query.value.trim().toLowerCase();
      if (!term) return list;
      return list.filter(
        (tracker) =>
          tracker.name.toLowerCase().includes(term) ||
          (tracker.category || '').toLowerCase().includes(term),
      );
    });

    const rangeDates = computed(() => {
      const days = [];
      for (let offset = range.value - 1; offset >= 0; offset -= 1) {
        days.push(addDays(todayString(), -offset));
      }
      return days;
    });

    const rangePeak = computed(() => {
      const tracker = selectedTracker.value;
      const series = trackerStats.value?.series || [];
      if (!tracker) return 0;
      const dateSet = new Set(rangeDates.value);
      const totals = new Map();
      for (const point of series) {
        if (!dateSet.has(point.date)) continue;
        if (tracker.type === 'boolean') {
          if (point.raw === true) totals.set(point.date, 1);
        } else if (['counter', 'number', 'rating', 'time-duration'].includes(tracker.type)) {
          const value = Number(point.value) || 0;
          totals.set(point.date, (totals.get(point.date) || 0) + value);
        } else {
          totals.set(point.date, (totals.get(point.date) || 0) + 1);
        }
      }
      return Math.max(...totals.values(), 0);
    });

    const trendTitle = computed(() => {
      const type = selectedTracker.value?.type;
      if (type === 'boolean') return 'Consistency';
      if (type === 'enum') return 'Choices over time';
      if (type === 'time') return 'Times logged';
      if (type === 'date' || type === 'datetime') return 'Timeline';
      if (type === 'text' || type === 'textarea') return 'Log activity';
      if (type === 'counter') return 'Daily total';
      return 'Trend';
    });

    const trendHint = computed(() => {
      const tracker = selectedTracker.value;
      const summary = selectedSummary.value;
      if (!tracker || !summary) return '';
      if (tracker.type === 'boolean') {
        return `${Math.round((summary.rate || 0) * 100)}% completion`;
      }
      if (['counter', 'number', 'rating', 'time-duration'].includes(tracker.type)) {
        const unit = tracker.unit ? ` ${tracker.unit}` : '';
        return rangePeak.value > 0 ? `Peak ${formatNumber(rangePeak.value)}${unit}` : '';
      }
      return `${summary.dataPoints || 0} ${summary.dataPoints === 1 ? 'entry' : 'entries'}`;
    });

    const selectedSummary = computed(() => trackerStats.value?.summary || null);
    const selectedTracker = computed(() => trackerStats.value?.tracker || null);
    const hasSelectedData = computed(
      () => Boolean(selectedSummary.value) && selectedSummary.value.dataPoints > 0,
    );

    const summaryCards = computed(() => {
      const summary = selectedSummary.value;
      const tracker = selectedTracker.value;
      if (!summary || !tracker) return [];
      const unit = tracker.unit ? ` ${tracker.unit}` : '';

      if (tracker.type === 'boolean') {
        return [
          { label: 'Completion rate', value: `${Math.round((summary.rate || 0) * 100)}%` },
          { label: 'Days logged', value: `${summary.trueCount || 0} yes` },
          { label: 'Data points', value: summary.dataPoints },
        ];
      }

      const cards = [];
      if (tracker.type === 'enum') {
        const choices = Object.entries(summary.choiceCounts || {}).sort((a, b) => b[1] - a[1]);
        if (choices.length) {
          cards.push({ label: 'Top choice', value: formatEntryValue(tracker, choices[0][0]) });
        }
      }
      if (['counter', 'time-duration'].includes(tracker.type) && summary.total !== undefined) {
        cards.push({ label: 'Total', value: `${formatNumber(summary.total)}${unit}` });
      }
      if (summary.average !== undefined) {
        cards.push({ label: 'Average', value: formatNumber(summary.average) });
      }
      if (summary.latest) {
        cards.push({ label: 'Latest', value: formatEntryValue(tracker, summary.latest.value) });
      }
      cards.push({ label: 'Data points', value: summary.dataPoints });
      return cards;
    });

    const recentSeries = computed(() => {
      const series = trackerStats.value?.series || [];
      return series.slice(-5).reverse();
    });

    async function loadStats() {
      loading.value = true;
      try {
        stats.value = await api.getStats();
        const trackers = stats.value.trackers || [];
        const preferred = trackers.find((tracker) => tracker.dataPoints > 0) || trackers[0];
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
      if (selectedTrackerId.value === trackerId && trackerStats.value?.tracker?.id === trackerId) {
        return;
      }
      selectedTrackerId.value = trackerId;
      const token = ++requestToken;
      trackerLoading.value = true;
      trackerStats.value = null;
      try {
        const result = await api.getTrackerStats(trackerId);
        if (token === requestToken) trackerStats.value = result;
      } catch (error) {
        if (token === requestToken) {
          trackerStats.value = null;
          notify(error.message, 'error');
        }
      } finally {
        if (token === requestToken) trackerLoading.value = false;
      }
    }

    function setRange(nextRange) {
      range.value = nextRange;
    }

    function hasSparkline(tracker) {
      return Array.isArray(tracker.sparkline) && tracker.sparkline.some((value) => value !== null);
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
      query,
      filteredTrackers,
      rangeDates,
      rangePeak,
      trendTitle,
      trendHint,
      selectedSummary,
      selectedTracker,
      hasSelectedData,
      summaryCards,
      recentSeries,
      setRange,
      selectTracker,
      hasSparkline,
      formatSummaryValue,
      fullTracker,
      formatEntryValue,
      formatNumber,
      formatDateShort,
      trackerEmoji,
      TYPE_LABELS,
    };
  },
  template: `
    <div>
      <div class="mb-8">
        <h1 class="text-[40px] font-semibold leading-[1.1] tracking-[-0.28px] text-ink dark:text-white">Insights</h1>
        <p class="mt-1 text-[17px] leading-[1.47] tracking-[-0.374px] text-ink-muted dark:text-[#cccccc]">Your trends and consistency at a glance</p>
      </div>

      <div v-if="loading" class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div v-for="n in 4" :key="n" class="h-28 animate-pulse rounded-[18px] bg-black/5 dark:bg-white/10"></div>
      </div>

      <template v-else-if="stats">
        <!-- Overview -->
        <div class="grid grid-cols-2 gap-4 md:grid-cols-4">
          <div class="rounded-[18px] border border-hairline bg-white p-6 dark:border-white/10 dark:bg-[#1d1d1f]">
            <div class="text-[34px] font-semibold leading-none tracking-[-0.374px] tabular-nums text-ink dark:text-white">{{ stats.currentStreak }}</div>
            <div class="mt-2 text-[14px] leading-[1.43] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]">Day streak</div>
          </div>
          <div class="rounded-[18px] border border-hairline bg-white p-6 dark:border-white/10 dark:bg-[#1d1d1f]">
            <div class="text-[34px] font-semibold leading-none tracking-[-0.374px] tabular-nums text-ink dark:text-white">{{ stats.dayCount }}</div>
            <div class="mt-2 text-[14px] leading-[1.43] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]">Days logged</div>
          </div>
          <div class="rounded-[18px] border border-hairline bg-white p-6 dark:border-white/10 dark:bg-[#1d1d1f]">
            <div class="text-[34px] font-semibold leading-none tracking-[-0.374px] tabular-nums text-ink dark:text-white">{{ stats.entryCount }}</div>
            <div class="mt-2 text-[14px] leading-[1.43] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]">Total entries</div>
          </div>
          <div class="rounded-[18px] border border-hairline bg-white p-6 dark:border-white/10 dark:bg-[#1d1d1f]">
            <div class="text-[34px] font-semibold leading-none tracking-[-0.374px] tabular-nums text-ink dark:text-white">{{ stats.longestStreak }}</div>
            <div class="mt-2 text-[14px] leading-[1.43] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]">Longest streak</div>
          </div>
        </div>

        <div class="mt-5 rounded-[18px] border border-hairline bg-white p-6 dark:border-white/10 dark:bg-[#1d1d1f]">
          <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span class="text-[17px] font-semibold leading-[1.24] tracking-[-0.374px] text-ink dark:text-white">Activity - last year</span>
            <span class="inline-flex items-center gap-1.5 text-[12px] tracking-[-0.12px] text-ink-muted dark:text-[#cccccc]">
              Less
              <span class="h-3 w-3 rounded-[3px] bg-black/[0.06] dark:bg-white/10"></span>
              <span class="h-3 w-3 rounded-[3px] bg-primary/45 dark:bg-primary-dark/45"></span>
              <span class="h-3 w-3 rounded-[3px] bg-primary dark:bg-primary-dark"></span>
              More
            </span>
          </div>
          <ActivityHeatmap v-if="stats.activityDays" :days="stats.activityDays" />
        </div>

        <!-- Sidebar + detail -->
        <div class="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside class="lg:sticky lg:top-[76px] lg:self-start">
            <div class="rounded-[18px] border border-hairline bg-white p-3 dark:border-white/10 dark:bg-[#1d1d1f]">
              <div class="hidden items-center justify-between px-2 pb-2 pt-1 lg:flex">
                <span class="text-[14px] font-semibold uppercase leading-[1.29] tracking-[0.06em] text-ink-muted dark:text-[#cccccc]">Trackers</span>
                <span class="text-[12px] tabular-nums text-ink-muted dark:text-[#cccccc]">{{ stats.trackers.length }}</span>
              </div>
              <div class="hidden px-1 pb-2 lg:block">
                <input
                  v-model="query"
                  type="search"
                  placeholder="Search trackers"
                  aria-label="Search trackers"
                  class="h-9 w-full rounded-full border border-black/[0.08] bg-black/[0.03] px-4 text-[14px] text-ink outline-none placeholder:text-ink-muted focus:border-primary-focus focus:ring-2 focus:ring-primary-focus/20 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-[#7a7a7a]"
                />
              </div>

              <div v-if="stats.trackers.length === 0" class="px-3 py-4 text-[14px] leading-[1.43] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]">
                No tracker data yet.
              </div>
              <div
                v-else
                class="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-0"
              >
                <button
                  v-for="tracker in filteredTrackers"
                  :key="tracker.trackerId"
                  type="button"
                  class="flex shrink-0 items-center gap-3 rounded-[14px] border px-3 py-2.5 text-left transition-colors lg:w-full lg:shrink"
                  :class="selectedTrackerId === tracker.trackerId
                    ? 'border-primary bg-primary/10 dark:border-primary-dark dark:bg-primary-dark/15'
                    : 'border-transparent hover:bg-black/[0.03] dark:hover:bg-white/10'"
                  @click="selectTracker(tracker.trackerId)"
                >
                  <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-primary/10 text-[16px] dark:bg-primary-dark/15">{{ trackerEmoji(fullTracker(tracker)) }}</span>
                  <span class="min-w-0 flex-1">
                    <span
                      class="block truncate text-[14px] font-semibold leading-[1.29] tracking-[-0.224px]"
                      :class="selectedTrackerId === tracker.trackerId ? 'text-primary dark:text-primary-dark' : 'text-ink dark:text-white'"
                    >{{ tracker.name }}</span>
                    <span class="mt-0.5 block truncate text-[12px] leading-none tracking-[-0.12px] text-ink-muted dark:text-[#cccccc]">
                      {{ tracker.dataPoints }} {{ tracker.dataPoints === 1 ? 'entry' : 'entries' }}
                    </span>
                  </span>
                  <span class="hidden shrink-0 flex-col items-end lg:flex">
                    <span class="block max-w-[110px] truncate text-[13px] font-semibold leading-[1.29] tabular-nums text-ink dark:text-white" :title="formatSummaryValue(fullTracker(tracker), tracker)">{{ formatSummaryValue(fullTracker(tracker), tracker) }}</span>
                    <TrackerSparkline
                      v-if="hasSparkline(tracker)"
                      class="mt-1.5"
                      :values="tracker.sparkline"
                      :type="tracker.type"
                    />
                    <span v-else class="mt-1 block text-[11px] leading-none tracking-[-0.1px] text-ink-muted dark:text-[#cccccc]">No data</span>
                  </span>
                </button>
              </div>
              <div
                v-if="stats.trackers.length > 0 && filteredTrackers.length === 0"
                class="px-3 py-4 text-[14px] leading-[1.43] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]"
              >
                No trackers match "{{ query }}".
              </div>
            </div>
          </aside>

          <section class="min-w-0">
            <div
              v-if="!selectedTracker && !trackerLoading"
              class="rounded-[18px] border border-hairline bg-white px-6 py-16 text-center dark:border-white/10 dark:bg-[#1d1d1f]"
            >
              <h3 class="text-[21px] font-semibold leading-[1.19] tracking-[0.231px] text-ink dark:text-white">Choose a tracker</h3>
              <p class="mt-1 text-[15px] leading-[1.47] tracking-[-0.374px] text-ink-muted dark:text-[#cccccc]">Select a tracker from the sidebar to see its trends.</p>
            </div>

            <div
              v-else
              class="rounded-[18px] border border-hairline bg-white p-6 dark:border-white/10 dark:bg-[#1d1d1f]"
            >
              <div class="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div v-if="selectedTracker" class="flex min-w-0 items-center gap-3">
                  <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] bg-primary/10 text-[20px] dark:bg-primary-dark/15">{{ trackerEmoji(selectedTracker) }}</div>
                  <div class="min-w-0">
                    <div class="truncate text-[17px] font-semibold leading-[1.24] tracking-[-0.374px] text-ink dark:text-white">{{ selectedTracker.name }}</div>
                    <div class="mt-0.5 text-[14px] leading-[1.43] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]">{{ TYPE_LABELS[selectedTracker.type] }}</div>
                  </div>
                </div>
                <div v-else class="h-10 w-40 animate-pulse rounded-full bg-black/5 dark:bg-white/10"></div>

                <div class="inline-flex items-center gap-0.5 rounded-full bg-black/5 p-1 dark:bg-white/10">
                  <button
                    v-for="days in [7, 14, 30]"
                    :key="days"
                    type="button"
                    class="inline-flex h-8 items-center justify-center rounded-full px-4 text-[14px] leading-none tracking-[-0.224px] transition-colors"
                    :class="range === days ? 'bg-white font-semibold text-ink dark:bg-[#272729] dark:text-white' : 'text-ink-muted dark:text-[#cccccc]'"
                    @click="setRange(days)"
                  >{{ days }}d</button>
                </div>
              </div>

              <div v-if="trackerLoading" class="space-y-4">
                <div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
                  <div v-for="n in 4" :key="n" class="h-24 animate-pulse rounded-[18px] bg-black/5 dark:bg-white/10"></div>
                </div>
                <div class="h-48 animate-pulse rounded-[18px] bg-black/5 dark:bg-white/10"></div>
              </div>

              <template v-else-if="selectedSummary">
                <div class="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
                  <div
                    v-for="card in summaryCards"
                    :key="card.label"
                    class="rounded-[18px] border border-divider-soft bg-pearl p-5 dark:border-white/10 dark:bg-[#2a2a2c]"
                  >
                    <div class="truncate text-[24px] font-semibold leading-tight tracking-[-0.374px] tabular-nums text-ink dark:text-white">{{ card.value }}</div>
                    <div class="mt-1 text-[14px] leading-[1.43] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]">{{ card.label }}</div>
                  </div>
                </div>

                <div v-if="hasSelectedData">
                  <div class="mb-3 flex items-center justify-between">
                    <span class="text-[14px] font-semibold leading-[1.29] tracking-[-0.224px] text-ink dark:text-white">{{ trendTitle }}</span>
                    <span class="text-[12px] tracking-[-0.12px] text-ink-muted dark:text-[#cccccc]">{{ trendHint }}</span>
                  </div>
                  <TrackerChart
                    :tracker="selectedTracker"
                    :series="trackerStats.series"
                    :dates="rangeDates"
                    :summary="selectedSummary"
                  />
                </div>

                <div
                  v-else
                  class="rounded-[18px] border border-dashed border-hairline px-6 py-12 text-center dark:border-white/15"
                >
                  <h3 class="text-[17px] font-semibold leading-[1.24] tracking-[-0.374px] text-ink dark:text-white">No entries yet</h3>
                  <p class="mt-1 text-[15px] leading-[1.47] tracking-[-0.374px] text-ink-muted dark:text-[#cccccc]">Log a value for this tracker on the Today page to start seeing trends.</p>
                </div>

                <div
                  v-if="recentSeries.length"
                  class="mt-6 border-t border-divider-soft pt-4 dark:border-white/10"
                >
                  <div class="mb-1 text-[14px] font-semibold leading-[1.29] tracking-[-0.224px] text-ink dark:text-white">Recent entries</div>
                  <ul class="divide-y divide-divider-soft dark:divide-white/10">
                    <li
                      v-for="point in recentSeries"
                      :key="point.date"
                      class="flex items-center justify-between gap-3 py-2.5 text-[14px] leading-[1.43]"
                    >
                      <span class="text-ink-muted dark:text-[#cccccc]">{{ formatDateShort(point.date) }}</span>
                      <span class="truncate text-right font-medium tabular-nums text-ink dark:text-white">{{ formatEntryValue(selectedTracker, point.raw) }}</span>
                    </li>
                  </ul>
                </div>
              </template>
            </div>
          </section>
        </div>
      </template>
    </div>
  `,
};
