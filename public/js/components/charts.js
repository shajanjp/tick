import {
  formatNumber,
  formatEntryValue,
  formatDateShort,
  formatWeekday,
} from '../utils.js';

const { computed } = Vue;

const CHART_W = 640;
const CHART_H = 200;
const PAD = { top: 14, right: 12, bottom: 28, left: 40 };
const PLOT_W = CHART_W - PAD.left - PAD.right;
const PLOT_H = CHART_H - PAD.top - PAD.bottom;

const PALETTE = [
  '#0066cc',
  '#34c759',
  '#ff9f0a',
  '#af52de',
  '#ff375f',
  '#5ac8fa',
  '#ffd60a',
  '#64d2ff',
];

const NUMERIC_TYPES = ['counter', 'number', 'rating', 'time-duration'];

function labelStep(count) {
  if (count <= 7) return 1;
  if (count <= 14) return 3;
  return 7;
}

function xAt(index, count) {
  if (count <= 1) return PAD.left + PLOT_W / 2;
  return PAD.left + (index / (count - 1)) * PLOT_W;
}

function yAt(value, lo, hi) {
  if (hi === lo) return PAD.top + PLOT_H / 2;
  return PAD.top + (1 - (value - lo) / (hi - lo)) * PLOT_H;
}

function parseTimeMinutes(value) {
  if (typeof value !== 'string') return null;
  const match = value.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function wordCount(value) {
  if (typeof value !== 'string') return 0;
  const trimmed = value.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function roundPath(points) {
  return points
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)},${point.y.toFixed(1)}`)
    .join(' ');
}

export const TrackerChart = {
  name: 'TrackerChart',
  props: {
    tracker: { type: Object, required: true },
    series: { type: Array, default: () => [] },
    dates: { type: Array, default: () => [] },
    summary: { type: Object, default: null },
  },
  setup(props) {
    const kind = computed(() => {
      const type = props.tracker?.type;
      if (type === 'boolean') return 'boolean';
      if (type === 'counter') return 'counter';
      if (type === 'enum') return 'enum';
      if (['number', 'rating', 'time-duration'].includes(type)) return 'line';
      if (type === 'time') return 'time';
      if (['date', 'datetime'].includes(type)) return 'timeline';
      return 'log';
    });

    const dayBuckets = computed(() => {
      const byDate = new Map();
      for (const point of props.series || []) {
        if (!byDate.has(point.date)) byDate.set(point.date, []);
        byDate.get(point.date).push(point);
      }
      return (props.dates || []).map((date) => {
        const points = byDate.get(date) || [];
        return { date, points, hasData: points.length > 0 };
      });
    });

    const step = computed(() => labelStep(dayBuckets.value.length));

    const xLabels = computed(() =>
      dayBuckets.value.map((bucket, index) => ({
        date: bucket.date,
        x: xAt(index, dayBuckets.value.length),
        text:
          index % step.value === 0
            ? dayBuckets.value.length >= 30
              ? formatDateShort(bucket.date)
              : formatWeekday(bucket.date)
            : '',
        anchor:
          index === 0
            ? 'start'
            : index === dayBuckets.value.length - 1
              ? 'end'
              : 'middle',
      })),
    );

    const lineModel = computed(() => {
      const buckets = dayBuckets.value;
      const count = buckets.length;
      const isRating = props.tracker.type === 'rating';
      const maxRating = Number(props.tracker.config?.maxRating) || 5;
      const goal = Number(props.tracker.config?.goal) || null;

      const data = buckets.map((bucket) => {
        const values = bucket.points
          .map((point) => Number(point.value))
          .filter((value) => Number.isFinite(value));
        let value = null;
        if (values.length) {
          const total = values.reduce((sum, item) => sum + item, 0);
          value = isRating ? total / values.length : total;
        }
        return { date: bucket.date, value };
      });

      const present = data.filter((item) => item.value !== null);
      if (!present.length) return { hasData: false, points: [], ticks: [], xLabels: xLabels.value };

      let lo;
      let hi;
      if (isRating) {
        lo = 0;
        hi = maxRating;
      } else {
        lo = Math.min(...present.map((item) => item.value));
        hi = Math.max(...present.map((item) => item.value));
        if (goal) {
          lo = Math.min(lo, goal);
          hi = Math.max(hi, goal);
        }
        if (lo > 0 && hi / lo < 2 && lo >= 1) {
          const padding = (hi - lo) * 0.15 || hi * 0.05;
          lo = Math.max(0, lo - padding);
          hi += padding;
        } else {
          lo = Math.min(0, lo);
        }
      }
      if (hi === lo) hi = lo + 1;

      const points = [];
      data.forEach((item, index) => {
        if (item.value === null) return;
        points.push({
          date: item.date,
          value: item.value,
          x: xAt(index, count),
          y: yAt(item.value, lo, hi),
        });
      });

      const linePath = roundPath(points);
      const baseY = PAD.top + PLOT_H;
      const areaPath =
        points.length > 1
          ? `${linePath} L${points[points.length - 1].x.toFixed(1)},${baseY} L${points[0].x.toFixed(1)},${baseY} Z`
          : '';
      const average = present.reduce((sum, item) => sum + item.value, 0) / present.length;
      const ticks = [lo, (lo + hi) / 2, hi].map((value) => ({
        value,
        y: yAt(value, lo, hi),
        label: formatNumber(Math.round(value * 100) / 100),
      }));

      return {
        hasData: true,
        points,
        linePath,
        areaPath,
        ticks,
        averageY: yAt(average, lo, hi),
        average,
        goal,
        goalY: goal ? yAt(goal, lo, hi) : null,
        showAverage: present.length > 1,
        xLabels: xLabels.value,
      };
    });

    const counterModel = computed(() => {
      const buckets = dayBuckets.value;
      const count = buckets.length;
      const goal = Number(props.tracker.config?.goal) || null;
      const baseY = PAD.top + PLOT_H;

      const days = buckets.map((bucket) => {
        const segments = [];
        for (const point of bucket.points) {
          if (Array.isArray(point.raw)) {
            for (const item of point.raw) {
              const value = Number(item && typeof item === 'object' ? item.value : item);
              if (Number.isFinite(value)) segments.push(value);
            }
          } else {
            const value = Number(point.value);
            if (Number.isFinite(value)) segments.push(value);
          }
        }
        const total = segments.reduce((sum, value) => sum + value, 0);
        return { date: bucket.date, segments, total, hasData: bucket.hasData };
      });

      let hi = Math.max(...days.map((day) => day.total), 0);
      if (goal) hi = Math.max(hi, goal);
      if (hi <= 0) hi = 1;

      const barWidth = Math.min(30, Math.max(3, (PLOT_W / Math.max(count, 1)) * 0.62));
      const bars = days.map((day, index) => {
        const center = xAt(index, count);
        const x = center - barWidth / 2;
        let cursorY = baseY;
        const stack = [];
        day.segments.forEach((value, segmentIndex) => {
          const height = (value / hi) * PLOT_H;
          cursorY -= height;
          stack.push({
            x,
            y: cursorY,
            height: Math.max(height, 0.5),
            opacity: Math.max(0.28, 0.95 - segmentIndex * 0.2),
          });
        });
        return {
          date: day.date,
          total: day.total,
          cx: center,
          x,
          stack,
          hasData: day.hasData,
        };
      });

      return {
        hasData: days.some((day) => day.hasData),
        bars,
        barWidth,
        goal,
        goalY: goal ? yAt(goal, 0, hi) : null,
        xLabels: xLabels.value,
      };
    });

    const enumModel = computed(() => {
      const buckets = dayBuckets.value;
      const configured = (props.tracker.config?.options || []).map((option, index) => ({
        id: option.id || option.label,
        label: option.label || option.id,
        emoji: option.emoji || '',
        color: option.color || PALETTE[index % PALETTE.length],
      }));
      const findOption = (value) =>
        configured.find(
          (option) =>
            option.id === value || option.label === value || option.emoji === value,
        );

      const colorFor = (key, fallbackIndex = 0) => {
        const option = findOption(key) || configured.find((item) => item.id === key);
        return option?.color || PALETTE[fallbackIndex % PALETTE.length];
      };

      const totals = new Map();
      const labels = new Map();
      const colors = new Map();
      configured.forEach((option, index) => {
        colors.set(option.id, option.color);
        labels.set(option.id, option);
      });

      const days = buckets.map((bucket) => {
        const counts = new Map();
        for (const point of bucket.points) {
          const items = Array.isArray(point.raw) ? point.raw : [point.raw];
          for (const item of items) {
            const option = findOption(item);
            const key = option ? option.id : String(item);
            if (!labels.has(key)) {
              labels.set(key, { id: key, label: String(item), emoji: '', color: PALETTE[totals.size % PALETTE.length] });
              colors.set(key, labels.get(key).color);
            }
            counts.set(key, (counts.get(key) || 0) + 1);
            totals.set(key, (totals.get(key) || 0) + 1);
          }
        }
        const segments = [...counts.entries()].map(([key, count]) => ({
          key,
          count,
          color: colors.get(key) || colorFor(key),
        }));
        return {
          date: bucket.date,
          segments,
          total: segments.reduce((sum, segment) => sum + segment.count, 0),
          hasData: bucket.hasData,
        };
      });

      const distribution = [...totals.entries()]
        .map(([key, count]) => ({
          id: key,
          label: labels.get(key)?.label || key,
          emoji: labels.get(key)?.emoji || '',
          color: colors.get(key) || PALETTE[0],
          count,
        }))
        .sort((a, b) => b.count - a.count);
      const totalCount = distribution.reduce((sum, item) => sum + item.count, 0);

      return {
        hasData: days.some((day) => day.hasData),
        days,
        distribution,
        totalCount,
        xLabels: xLabels.value,
      };
    });

    const enumBarModel = computed(() => {
      const model = enumModel.value;
      const buckets = dayBuckets.value;
      const count = buckets.length;
      const baseY = PAD.top + PLOT_H;
      const maxTotal = Math.max(...model.days.map((day) => day.total), 1);
      const barWidth = Math.min(30, Math.max(3, (PLOT_W / Math.max(count, 1)) * 0.62));

      const bars = model.days.map((day, index) => {
        const center = xAt(index, count);
        const x = center - barWidth / 2;
        let cursorY = baseY;
        const stack = day.segments.map((segment) => {
          const height = (segment.count / maxTotal) * PLOT_H;
          cursorY -= height;
          return {
            key: segment.key,
            color: segment.color,
            count: segment.count,
            x,
            y: cursorY,
            height: Math.max(height, 1),
          };
        });
        return { date: day.date, cx: center, stack, total: day.total };
      });
      return { bars, barWidth };
    });

    const donutSegments = computed(() => {
      const model = enumModel.value;
      const radius = 42;
      const circumference = 2 * Math.PI * radius;
      if (!model.totalCount) return [];
      let offset = 0;
      return model.distribution.map((item) => {
        const fraction = item.count / model.totalCount;
        const length = fraction * circumference;
        const segment = {
          ...item,
          color: item.color,
          dashArray: `${length.toFixed(2)} ${(circumference - length).toFixed(2)}`,
          dashOffset: -offset,
        };
        offset += length;
        return segment;
      });
    });

    const timeModel = computed(() => {
      const buckets = dayBuckets.value;
      const count = buckets.length;
      const dots = [];
      buckets.forEach((bucket, index) => {
        for (const point of bucket.points) {
          const raw = point.value ?? point.raw;
          const minutes = parseTimeMinutes(raw);
          if (minutes === null) continue;
          dots.push({
            date: bucket.date,
            label: raw,
            x: xAt(index, count),
            y: yAt(minutes, 0, 1440),
          });
        }
      });
      const ticks = [
        { value: 1440, label: '12a' },
        { value: 1080, label: '6a' },
        { value: 720, label: '12p' },
        { value: 360, label: '6p' },
        { value: 0, label: '12a' },
      ].map((tick) => ({ ...tick, y: yAt(tick.value, 0, 1440) }));
      return { dots, ticks, xLabels: xLabels.value };
    });

    const timelineModel = computed(() => {
      const buckets = dayBuckets.value;
      const count = buckets.length;
      const midY = PAD.top + PLOT_H / 2;
      const dots = [];
      buckets.forEach((bucket, index) => {
        if (!bucket.points.length) return;
        const text = bucket.points
          .map((point) => formatEntryValue(props.tracker, point.value ?? point.raw))
          .join(', ');
        dots.push({
          date: bucket.date,
          label: text,
          x: xAt(index, count),
          y: midY,
        });
      });
      return { dots, midY, xLabels: xLabels.value };
    });

    const stripCells = computed(() =>
      dayBuckets.value.map((bucket) => {
        if (kind.value === 'boolean') {
          if (!bucket.points.length) return { date: bucket.date, state: 'missing' };
          const yes = bucket.points.some((point) => point.raw === true);
          return { date: bucket.date, state: yes ? 'yes' : 'no' };
        }
        return { date: bucket.date, state: bucket.points.length ? 'logged' : 'missing' };
      }),
    );

    const wordModel = computed(() => {
      if (!['text', 'textarea'].includes(props.tracker.type)) return null;
      const buckets = dayBuckets.value;
      const values = buckets.map((bucket) => {
        if (!bucket.points.length) return null;
        return bucket.points.reduce((max, point) => {
          const raw = point.raw ?? point.value;
          return Math.max(max, wordCount(typeof raw === 'string' ? raw : String(raw ?? '')));
        }, 0);
      });
      if (!values.some((value) => value !== null)) return null;
      const max = Math.max(...values.filter((value) => value !== null), 1);
      const width = CHART_W;
      const height = 72;
      const pad = 10;
      const points = [];
      values.forEach((value, index) => {
        if (value === null) return;
        points.push({
          x: pad + (index / Math.max(buckets.length - 1, 1)) * (width - pad * 2),
          y: pad + (1 - value / max) * (height - pad * 2),
          date: buckets[index].date,
          words: value,
        });
      });
      return {
        width,
        height,
        path: roundPath(points),
        points,
        max,
      };
    });

    return {
      kind,
      dayBuckets,
      lineModel,
      counterModel,
      enumModel,
      enumBarModel,
      donutSegments,
      timeModel,
      timelineModel,
      stripCells,
      wordModel,
      formatEntryValue,
      formatNumber,
    };
  },
  template: `
    <div>
      <!-- Boolean: consistency strip -->
      <template v-if="kind === 'boolean'">
        <div
          class="grid gap-1.5"
          :style="{ gridTemplateColumns: 'repeat(' + dayBuckets.length + ', minmax(0, 1fr))' }"
        >
          <div
            v-for="cell in stripCells"
            :key="cell.date"
            class="aspect-square w-full max-w-[44px] rounded-[9px] transition-colors"
            :class="cell.state === 'yes'
              ? 'bg-primary dark:bg-primary-dark'
              : cell.state === 'no'
                ? 'bg-black/15 dark:bg-white/20'
                : 'border border-black/[0.06] bg-black/[0.03] dark:border-white/10 dark:bg-white/[0.04]'"
            :title="cell.date + ': ' + (cell.state === 'missing' ? 'No entry' : cell.state === 'yes' ? 'Yes' : 'No')"
          ></div>
        </div>
        <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-ink-muted dark:text-[#cccccc]">
          <span class="inline-flex items-center gap-1.5"><span class="h-3 w-3 rounded-[4px] bg-primary dark:bg-primary-dark"></span>Yes</span>
          <span class="inline-flex items-center gap-1.5"><span class="h-3 w-3 rounded-[4px] bg-black/15 dark:bg-white/20"></span>No</span>
          <span class="inline-flex items-center gap-1.5"><span class="h-3 w-3 rounded-[4px] border border-black/[0.06] bg-black/[0.03] dark:border-white/10 dark:bg-white/[0.04]"></span>Not logged</span>
        </div>
        <div
          class="mt-2 grid gap-1.5 text-[11px] leading-none text-ink-muted dark:text-[#cccccc]"
          :style="{ gridTemplateColumns: 'repeat(' + dayBuckets.length + ', minmax(0, 1fr))' }"
        >
          <span v-for="(label, index) in lineModel.xLabels" :key="label.date" class="truncate text-center">
            {{ index % (dayBuckets.length <= 7 ? 1 : dayBuckets.length <= 14 ? 3 : 7) === 0 ? (dayBuckets.length >= 30 ? label.date.slice(5).replace('-', '/') : label.text) : '' }}
          </span>
        </div>
      </template>

      <!-- Log-only (text/textarea): contribution strip + writing volume -->
      <template v-else-if="kind === 'log'">
        <div
          class="grid gap-1.5"
          :style="{ gridTemplateColumns: 'repeat(' + dayBuckets.length + ', minmax(0, 1fr))' }"
        >
          <div
            v-for="cell in stripCells"
            :key="cell.date"
            class="aspect-square w-full max-w-[44px] rounded-[9px] transition-colors"
            :class="cell.state === 'logged'
              ? 'bg-primary dark:bg-primary-dark'
              : 'border border-black/[0.06] bg-black/[0.03] dark:border-white/10 dark:bg-white/[0.04]'"
            :title="cell.date + ': ' + (cell.state === 'logged' ? 'Logged' : 'Not logged')"
          ></div>
        </div>
        <div
          class="mt-2 grid gap-1.5 text-[11px] leading-none text-ink-muted dark:text-[#cccccc]"
          :style="{ gridTemplateColumns: 'repeat(' + dayBuckets.length + ', minmax(0, 1fr))' }"
        >
          <span v-for="(label, index) in lineModel.xLabels" :key="label.date" class="truncate text-center">
            {{ index % (dayBuckets.length <= 7 ? 1 : dayBuckets.length <= 14 ? 3 : 7) === 0 ? label.text : '' }}
          </span>
        </div>
        <div v-if="wordModel" class="mt-5 border-t border-divider-soft pt-4 dark:border-white/10">
          <div class="mb-1 flex items-center justify-between text-[12px] text-ink-muted dark:text-[#cccccc]">
            <span class="font-semibold text-ink dark:text-white">Writing volume</span>
            <span>peak {{ wordModel.max }} words</span>
          </div>
          <svg :viewBox="'0 0 ' + wordModel.width + ' ' + wordModel.height" class="block h-auto w-full" role="img" aria-label="Words written per day">
            <path :d="wordModel.path" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-primary dark:text-primary-dark" />
            <circle
              v-for="point in wordModel.points"
              :key="point.date"
              :cx="point.x"
              :cy="point.y"
              r="3"
              fill="currentColor"
              class="text-primary dark:text-primary-dark"
            >
              <title>{{ point.date }}: {{ point.words }} words</title>
            </circle>
          </svg>
        </div>
      </template>

      <!-- Numeric line chart -->
      <template v-else-if="kind === 'line'">
        <svg v-if="lineModel.hasData" viewBox="0 0 640 200" class="block h-auto w-full" role="img" aria-label="Trend chart">
          <line
            v-for="tick in lineModel.ticks"
            :key="'grid-' + tick.label"
            :x1="40"
            :x2="628"
            :y1="tick.y"
            :y2="tick.y"
            stroke="currentColor"
            stroke-width="1"
            class="text-black/[0.07] dark:text-white/10"
          />
          <text
            v-for="tick in lineModel.ticks"
            :key="'tick-' + tick.label"
            :x="32"
            :y="tick.y + 4"
            text-anchor="end"
            font-size="11"
            fill="currentColor"
            class="text-ink-muted dark:text-[#cccccc]"
          >{{ tick.label }}</text>

          <line
            v-if="lineModel.goalY !== null"
            :x1="40"
            :x2="628"
            :y1="lineModel.goalY"
            :y2="lineModel.goalY"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-dasharray="4 4"
            class="text-[#ff9f0a] dark:text-[#ffd60a]"
          />
          <text
            v-if="lineModel.goalY !== null"
            x="628"
            :y="lineModel.goalY - 5"
            text-anchor="end"
            font-size="10"
            fill="currentColor"
            class="text-[#ff9f0a] dark:text-[#ffd60a]"
          >Goal {{ formatNumber(lineModel.goal) }}</text>

          <line
            v-if="lineModel.showAverage"
            :x1="40"
            :x2="628"
            :y1="lineModel.averageY"
            :y2="lineModel.averageY"
            stroke="currentColor"
            stroke-width="1"
            stroke-dasharray="2 5"
            class="text-ink-muted/70 dark:text-[#cccccc]/70"
          />

          <path v-if="lineModel.areaPath" :d="lineModel.areaPath" fill="currentColor" class="text-primary/[0.08] dark:text-primary-dark/[0.12]" />
          <path
            :d="lineModel.linePath"
            fill="none"
            stroke="currentColor"
            stroke-width="2.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            class="text-primary dark:text-primary-dark"
          />
          <circle
            v-for="point in lineModel.points"
            :key="point.date"
            :cx="point.x"
            :cy="point.y"
            r="3.5"
            fill="currentColor"
            stroke="white"
            stroke-width="1.5"
            class="text-primary dark:text-primary-dark"
          >
            <title>{{ point.date }}: {{ formatEntryValue(tracker, point.value) }}</title>
          </circle>

          <template v-for="(label, index) in lineModel.xLabels" :key="'x-' + label.date">
            <text
              v-if="index % (dayBuckets.length <= 7 ? 1 : dayBuckets.length <= 14 ? 3 : 7) === 0"
              :x="label.x"
              y="192"
              :text-anchor="label.anchor"
              font-size="11"
              fill="currentColor"
              class="text-ink-muted dark:text-[#cccccc]"
            >{{ label.text }}</text>
          </template>
        </svg>
        <p v-else class="py-8 text-center text-[14px] text-ink-muted dark:text-[#cccccc]">No numeric entries in this range.</p>
      </template>

      <!-- Counter: stacked bars with goal -->
      <template v-else-if="kind === 'counter'">
        <svg v-if="counterModel.hasData" viewBox="0 0 640 200" class="block h-auto w-full" role="img" aria-label="Daily totals">
          <line
            v-for="n in 2"
            :key="'base-' + n"
            :x1="40"
            :x2="628"
            :y1="n === 1 ? 14 : 172"
            :y2="n === 1 ? 14 : 172"
            stroke="currentColor"
            stroke-width="1"
            class="text-black/[0.07] dark:text-white/10"
          />
          <line
            v-if="counterModel.goalY !== null"
            :x1="40"
            :x2="628"
            :y1="counterModel.goalY"
            :y2="counterModel.goalY"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-dasharray="4 4"
            class="text-[#ff9f0a] dark:text-[#ffd60a]"
          />
          <text
            v-if="counterModel.goalY !== null"
            x="628"
            :y="counterModel.goalY - 5"
            text-anchor="end"
            font-size="10"
            fill="currentColor"
            class="text-[#ff9f0a] dark:text-[#ffd60a]"
          >Goal {{ formatNumber(counterModel.goal) }}</text>

          <g v-for="bar in counterModel.bars" :key="bar.date">
            <title>{{ bar.date }}: {{ formatNumber(bar.total) }} {{ selectedUnit(tracker) }}</title>
            <rect
              v-for="(segment, index) in bar.stack"
              :key="index"
              :x="segment.x"
              :y="segment.y"
              :width="counterModel.barWidth"
              :height="segment.height"
              rx="2"
              fill="currentColor"
              :fill-opacity="segment.opacity"
              class="text-primary dark:text-primary-dark"
            />
          </g>

          <template v-for="label in counterModel.xLabels" :key="'x-' + label.date">
            <text
              v-if="label.text"
              :x="label.x"
              y="192"
              :text-anchor="label.anchor"
              font-size="11"
              fill="currentColor"
              class="text-ink-muted dark:text-[#cccccc]"
            >{{ label.text }}</text>
          </template>
        </svg>
        <p v-else class="py-8 text-center text-[14px] text-ink-muted dark:text-[#cccccc]">No entries in this range.</p>
      </template>

      <!-- Enum: stacked bars + distribution donut -->
      <template v-else-if="kind === 'enum'">
        <div v-if="enumModel.hasData" class="grid gap-6 sm:grid-cols-[minmax(0,1fr)_210px]">
          <div>
            <svg viewBox="0 0 640 200" class="block h-auto w-full" role="img" aria-label="Choices over time">
              <line x1="40" x2="628" y1="172" y2="172" stroke="currentColor" stroke-width="1" class="text-black/[0.07] dark:text-white/10" />
              <g v-for="bar in enumBarModel.bars" :key="bar.date">
                <title>{{ bar.date }}: {{ bar.total }} selected</title>
                <rect
                  v-for="(segment, index) in bar.stack"
                  :key="index"
                  :x="segment.x"
                  :y="segment.y"
                  :width="enumBarModel.barWidth"
                  :height="segment.height"
                  rx="1.5"
                  :style="{ fill: segment.color }"
                />
              </g>
              <template v-for="label in enumModel.xLabels" :key="'x-' + label.date">
                <text
                  v-if="label.text"
                  :x="label.x"
                  y="192"
                  :text-anchor="label.anchor"
                  font-size="11"
                  fill="currentColor"
                  class="text-ink-muted dark:text-[#cccccc]"
                >{{ label.text }}</text>
              </template>
            </svg>
          </div>
          <div class="flex items-center gap-4 sm:flex-col sm:items-stretch">
            <div class="relative mx-auto h-[112px] w-[112px] shrink-0">
              <svg viewBox="0 0 100 100" class="h-full w-full -rotate-90" role="img" aria-label="Choice distribution">
                <circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" stroke-width="14" class="text-black/[0.06] dark:text-white/10" />
                <circle
                  v-for="segment in donutSegments"
                  :key="segment.id"
                  cx="50"
                  cy="50"
                  r="42"
                  fill="none"
                  stroke-width="14"
                  :stroke-dasharray="segment.dashArray"
                  :stroke-dashoffset="segment.dashOffset"
                  :style="{ stroke: segment.color }"
                >
                  <title>{{ segment.label }}: {{ segment.count }}</title>
                </circle>
              </svg>
              <div class="absolute inset-0 flex flex-col items-center justify-center">
                <span class="text-[20px] font-semibold leading-none tabular-nums text-ink dark:text-white">{{ enumModel.totalCount }}</span>
                <span class="mt-0.5 text-[10px] uppercase tracking-[0.06em] text-ink-muted dark:text-[#cccccc]">logged</span>
              </div>
            </div>
            <ul class="min-w-0 flex-1 space-y-1.5">
              <li v-for="item in enumModel.distribution" :key="item.id" class="flex items-center gap-2 text-[13px]">
                <span class="h-2.5 w-2.5 shrink-0 rounded-full" :style="{ background: item.color }"></span>
                <span class="min-w-0 flex-1 truncate text-ink dark:text-white">{{ item.emoji }} {{ item.label }}</span>
                <span class="shrink-0 tabular-nums text-ink-muted dark:text-[#cccccc]">{{ item.count }}</span>
              </li>
            </ul>
          </div>
        </div>
        <p v-else class="py-8 text-center text-[14px] text-ink-muted dark:text-[#cccccc]">No choices logged in this range.</p>
      </template>

      <!-- Time of day scatter -->
      <template v-else-if="kind === 'time'">
        <svg v-if="timeModel.dots.length" viewBox="0 0 640 200" class="block h-auto w-full" role="img" aria-label="Time of day scatter">
          <g v-for="tick in timeModel.ticks" :key="tick.label + tick.value">
            <line x1="40" x2="628" :y1="tick.y" :y2="tick.y" stroke="currentColor" stroke-width="1" class="text-black/[0.07] dark:text-white/10" />
            <text :x="32" :y="tick.y + 4" text-anchor="end" font-size="11" fill="currentColor" class="text-ink-muted dark:text-[#cccccc]">{{ tick.label }}</text>
          </g>
          <circle
            v-for="(dot, index) in timeModel.dots"
            :key="dot.date + index"
            :cx="dot.x"
            :cy="dot.y"
            r="4.5"
            fill="currentColor"
            stroke="white"
            stroke-width="1.5"
            class="text-primary dark:text-primary-dark"
          >
            <title>{{ dot.date }}: {{ dot.label }}</title>
          </circle>
          <template v-for="label in timeModel.xLabels" :key="'x-' + label.date">
            <text
              v-if="label.text"
              :x="label.x"
              y="192"
              :text-anchor="label.anchor"
              font-size="11"
              fill="currentColor"
              class="text-ink-muted dark:text-[#cccccc]"
            >{{ label.text }}</text>
          </template>
        </svg>
        <p v-else class="py-8 text-center text-[14px] text-ink-muted dark:text-[#cccccc]">No time entries in this range.</p>
      </template>

      <!-- Date / datetime timeline -->
      <template v-else-if="kind === 'timeline'">
        <svg v-if="timelineModel.dots.length" viewBox="0 0 640 200" class="block h-auto w-full" role="img" aria-label="Event timeline">
          <line :x1="40" x2="628" :y1="timelineModel.midY" :y2="timelineModel.midY" stroke="currentColor" stroke-width="2" class="text-black/10 dark:text-white/10" />
          <circle
            v-for="(dot, index) in timelineModel.dots"
            :key="dot.date + index"
            :cx="dot.x"
            :cy="dot.y"
            r="6"
            fill="currentColor"
            stroke="white"
            stroke-width="2"
            class="text-primary dark:text-primary-dark"
          >
            <title>{{ dot.date }}: {{ dot.label }}</title>
          </circle>
          <template v-for="label in timelineModel.xLabels" :key="'x-' + label.date">
            <text
              v-if="label.text"
              :x="label.x"
              y="192"
              :text-anchor="label.anchor"
              font-size="11"
              fill="currentColor"
              class="text-ink-muted dark:text-[#cccccc]"
            >{{ label.text }}</text>
          </template>
        </svg>
        <p v-else class="py-8 text-center text-[14px] text-ink-muted dark:text-[#cccccc]">No events in this range.</p>
      </template>
    </div>
  `,
  methods: {
    selectedUnit(tracker) {
      return tracker.unit || '';
    },
  },
};

export const ActivityHeatmap = {
  name: 'ActivityHeatmap',
  props: {
    days: { type: Array, default: () => [] },
  },
  setup(props) {
    const max = computed(() => {
      const value = Math.max(...(props.days || []).map((day) => day.count), 0);
      return value > 0 ? value : 1;
    });

    const paddedCells = computed(() => {
      const days = props.days || [];
      if (!days.length) return [];
      const [year, month, day] = days[0].date.split('-').map(Number);
      const firstWeekday = (new Date(year, month - 1, day).getDay() + 6) % 7;
      const padded = Array.from({ length: firstWeekday }, () => null).concat(days);
      while (padded.length % 7 !== 0) padded.push(null);
      return padded.map((item, index) => {
        if (!item) return { key: `pad-${index}`, empty: true };
        const level = item.count === 0 ? 0 : Math.min(4, Math.ceil((item.count / max.value) * 4));
        return { ...item, level, key: item.date, empty: false };
      });
    });

    const weekCount = computed(() => Math.ceil(paddedCells.value.length / 7));

    const monthLabels = computed(() => {
      const labels = new Array(weekCount.value).fill('');
      for (let column = 0; column < weekCount.value; column += 1) {
        for (let row = 0; row < 7; row += 1) {
          const cell = paddedCells.value[column * 7 + row];
          if (!cell || cell.empty) continue;
          const [, month, day] = cell.date.split('-').map(Number);
          if (day === 1 && !labels[column]) {
            labels[column] = new Intl.DateTimeFormat(undefined, { month: 'short' }).format(
              new Date(Number(cell.date.slice(0, 4)), month - 1, 1),
            );
          }
        }
      }
      return labels;
    });

    const weekdayLabels = ['Mon', '', 'Wed', '', 'Fri', '', ''];

    function cellClass(level) {
      if (level === 0) return 'bg-black/[0.06] dark:bg-white/10';
      if (level === 1) return 'bg-primary/25 dark:bg-primary-dark/25';
      if (level === 2) return 'bg-primary/45 dark:bg-primary-dark/45';
      if (level === 3) return 'bg-primary/70 dark:bg-primary-dark/70';
      return 'bg-primary dark:bg-primary-dark';
    }

    return { paddedCells, weekCount, monthLabels, weekdayLabels, cellClass };
  },
  template: `
    <div class="overflow-x-auto pb-1">
      <div class="min-w-[720px]">
        <div
          class="mb-1 grid gap-[3px] pl-[25px] text-[10px] leading-none text-ink-muted dark:text-[#cccccc]"
          :style="{ gridTemplateColumns: 'repeat(' + weekCount + ', minmax(0, 1fr))' }"
        >
          <span v-for="(label, index) in monthLabels" :key="index" class="truncate">{{ label }}</span>
        </div>
        <div
          class="grid gap-[3px]"
          :style="{
            gridTemplateRows: 'repeat(7, auto)',
            gridTemplateColumns: '22px',
            gridAutoFlow: 'column',
            gridAutoColumns: 'minmax(0, 1fr)',
          }"
        >
          <span
            v-for="(label, index) in weekdayLabels"
            :key="'day-' + index"
            class="flex items-center text-[10px] leading-none text-ink-muted dark:text-[#cccccc]"
          >{{ label }}</span>
          <div
            v-for="cell in paddedCells"
            :key="cell.key"
            :title="cell.empty ? '' : cell.date + ': ' + cell.count + ' logged'"
            class="aspect-square w-full rounded-[3px]"
            :class="cell.empty ? '' : cellClass(cell.level)"
          ></div>
        </div>
      </div>
    </div>
  `,
};

export const TrackerSparkline = {
  name: 'TrackerSparkline',
  props: {
    values: { type: Array, default: () => [] },
    type: { type: String, default: '' },
  },
  setup(props) {
    const isNumeric = computed(() => NUMERIC_TYPES.includes(props.type));
    const isBoolean = computed(() => props.type === 'boolean');

    const cells = computed(() =>
      (props.values || []).map((value) => {
        if (value === null || value === undefined) return 'missing';
        if (isBoolean.value) return value ? 'on' : 'off';
        return value > 0 ? 'on' : 'off';
      }),
    );

    const line = computed(() => {
      const values = props.values || [];
      const present = values
        .map((value, index) => ({ value, index }))
        .filter((item) => item.value !== null && Number.isFinite(Number(item.value)));
      if (!present.length) return null;
      const numbers = present.map((item) => Number(item.value));
      let lo = Math.min(...numbers);
      let hi = Math.max(...numbers);
      if (hi === lo) {
        hi = lo + 1;
        lo = lo - 1;
      }
      const width = 64;
      const height = 18;
      const pad = 2;
      const count = Math.max(values.length - 1, 1);
      const points = present.map((item) => ({
        x: pad + (item.index / count) * (width - pad * 2),
        y: pad + (1 - (Number(item.value) - lo) / (hi - lo)) * (height - pad * 2),
      }));
      const path = points
        .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)},${point.y.toFixed(1)}`)
        .join(' ');
      return { width, height, path, points };
    });

    return { isNumeric, isBoolean, cells, line };
  },
  template: `
    <span class="inline-flex items-center">
      <template v-if="isNumeric">
        <svg v-if="line" :viewBox="'0 0 ' + line.width + ' ' + line.height" class="block h-[18px] w-16" aria-hidden="true">
          <path :d="line.path" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="text-primary dark:text-primary-dark" />
          <circle
            v-for="(point, index) in line.points"
            :key="index"
            :cx="point.x"
            :cy="point.y"
            r="1.2"
            fill="currentColor"
            class="text-primary dark:text-primary-dark"
          />
        </svg>
        <span v-else class="text-[11px] text-ink-muted dark:text-[#cccccc]">-</span>
      </template>
      <span v-else class="inline-flex items-center gap-[2px]">
        <span
          v-for="(state, index) in cells"
          :key="index"
          class="h-[9px] w-[9px] rounded-[2.5px]"
          :class="state === 'on'
            ? 'bg-primary dark:bg-primary-dark'
            : state === 'off'
              ? 'bg-black/15 dark:bg-white/20'
              : 'bg-black/[0.05] dark:bg-white/10'"
        ></span>
      </span>
    </span>
  `,
};
