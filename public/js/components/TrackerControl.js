import {
  isMultiEntry,
  formatEntryValue,
  toLocalDateTimeInput,
  fromLocalDateTimeInput,
  formatNumber,
} from '../utils.js';

const { computed, ref, watch } = Vue;

export default {
  name: 'TrackerControl',
  props: {
    tracker: { type: Object, required: true },
    modelValue: { default: null },
  },
  emits: ['save'],
  setup(props, { emit }) {
    const type = computed(() => props.tracker.type);
    const multiple = computed(() => isMultiEntry(props.tracker));
    const step = computed(() => Number(props.tracker.config?.step) || 1);
    const maxRating = computed(() => Number(props.tracker.config?.maxRating) || 5);
    const enumOptions = computed(() => props.tracker.config?.options || []);
    const multiSelectEnum = computed(
      () => type.value === 'enum' && !multiple.value && Boolean(props.tracker.config?.allowMultipleSelection),
    );
    const durationPresets = [15, 30, 45, 60];

    const entries = computed(() => (Array.isArray(props.modelValue) ? props.modelValue : []));
    const counterTotal = computed(() =>
      entries.value.reduce((sum, item) => sum + (Number(item) || 0), 0),
    );

    const draft = ref('');
    const draftNumber = ref('');
    const draftDatetime = ref('');
    const appendText = ref('');
    const appendNumber = ref('');
    const appendDate = ref('');
    const appendTime = ref('');
    const appendDatetime = ref('');

    watch(
      () => props.modelValue,
      (value) => {
        if (type.value === 'text' || type.value === 'textarea') {
          draft.value = typeof value === 'string' ? value : '';
        }
        if (type.value === 'number' || type.value === 'time-duration') {
          draftNumber.value = value === null || value === undefined ? '' : String(value);
        }
        if (type.value === 'datetime') {
          draftDatetime.value = toLocalDateTimeInput(value);
        }
      },
      { immediate: true },
    );

    function emitSave(value) {
      emit('save', value);
    }

    // Text and long text save on blur / enter
    function saveText() {
      const value = draft.value.trim();
      emitSave(value === '' ? null : draft.value);
    }

    // Number and duration
    function saveNumber() {
      if (draftNumber.value === '' || draftNumber.value === null) {
        emitSave(null);
        return;
      }
      const number = Number(draftNumber.value);
      if (!Number.isFinite(number)) return;
      emitSave(number);
    }

    function saveDurationPreset(minutes) {
      draftNumber.value = String(minutes);
      emitSave(minutes);
    }

    // Date / datetime
    function saveDatetime() {
      emitSave(fromLocalDateTimeInput(draftDatetime.value));
    }

    function saveDirect(event) {
      const value = event.target.value;
      emitSave(value === '' ? null : value);
    }

    // Boolean
    const boolValue = computed(() => props.modelValue === true);
    function toggleBool() {
      emitSave(!boolValue.value);
    }

    // Single counter
    const counterValue = computed(() => Number(props.modelValue) || 0);
    function adjustCounter(delta) {
      const next = counterValue.value + delta * step.value;
      emitSave(Math.max(0, Math.round(next * 100) / 100));
    }

    // Multi counter
    function addCounterEntry() {
      emitSave([...entries.value, step.value]);
    }

    function removeCounterEntry() {
      if (entries.value.length === 0) return;
      const next = [...entries.value];
      const last = Number(next.pop()) || 0;
      const remaining = last - step.value;
      if (remaining > 0) next.push(remaining);
      emitSave(next.length > 0 ? next : null);
    }

    // Enum
    function isEnumSelected(id) {
      if (multiSelectEnum.value) {
        return Array.isArray(props.modelValue) && props.modelValue.includes(id);
      }
      return props.modelValue === id;
    }

    function toggleEnum(id) {
      if (multiSelectEnum.value) {
        const current = Array.isArray(props.modelValue) ? [...props.modelValue] : [];
        const index = current.indexOf(id);
        if (index >= 0) current.splice(index, 1);
        else current.push(id);
        emitSave(current.length > 0 ? current : null);
        return;
      }
      emitSave(props.modelValue === id ? null : id);
    }

    // Rating
    const ratingValue = computed(() => Number(props.modelValue) || 0);
    function setRating(score) {
      emitSave(ratingValue.value === score ? null : score);
    }

    // Multiple entries (non-counter)
    function appendEntry(value) {
      if (value === null || value === undefined || value === '') return;
      emitSave([...entries.value, value]);
    }

    function appendTextEntry() {
      const value = appendText.value.trim();
      if (!value) return;
      appendEntry(value);
      appendText.value = '';
    }

    function appendNumberEntry() {
      if (appendNumber.value === '') return;
      const number = Number(appendNumber.value);
      if (!Number.isFinite(number)) return;
      appendEntry(number);
      appendNumber.value = '';
    }

    function appendDateEntry() {
      if (!appendDate.value) return;
      appendEntry(appendDate.value);
      appendDate.value = '';
    }

    function appendTimeEntry() {
      if (!appendTime.value) return;
      appendEntry(appendTime.value);
      appendTime.value = '';
    }

    function appendDatetimeEntry() {
      const iso = fromLocalDateTimeInput(appendDatetime.value);
      if (!iso) return;
      appendEntry(iso);
      appendDatetime.value = '';
    }

    function removeEntryAt(index) {
      const next = entries.value.filter((_, i) => i !== index);
      emitSave(next.length > 0 ? next : null);
    }

    return {
      type,
      multiple,
      step,
      maxRating,
      enumOptions,
      multiSelectEnum,
      entries,
      counterTotal,
      draft,
      draftNumber,
      draftDatetime,
      appendText,
      appendNumber,
      appendDate,
      appendTime,
      appendDatetime,
      durationPresets,
      boolValue,
      counterValue,
      ratingValue,
      emitSave,
      saveText,
      saveNumber,
      saveDurationPreset,
      saveDatetime,
      saveDirect,
      toggleBool,
      adjustCounter,
      addCounterEntry,
      removeCounterEntry,
      isEnumSelected,
      toggleEnum,
      setRating,
      appendEntry,
      appendTextEntry,
      appendNumberEntry,
      appendDateEntry,
      appendTimeEntry,
      appendDatetimeEntry,
      removeEntryAt,
      formatEntryValue,
      formatNumber,
    };
  },
  template: `
    <div>
      <!-- Multiple entry trackers -->
      <template v-if="multiple">
        <!-- counter (multi) -->
        <template v-if="type === 'counter'">
          <div class="flex items-center justify-between">
            <div>
              <div class="text-[34px] font-semibold leading-none tracking-[-0.374px] tabular-nums text-ink dark:text-white">{{ formatNumber(counterTotal) }}</div>
              <div class="mt-1 text-[14px] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]">{{ tracker.unit || 'total' }}</div>
            </div>
            <div class="flex items-center gap-2">
              <button
                class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/5 text-xl leading-none text-ink transition-transform active:scale-95 disabled:opacity-40 dark:bg-white/10 dark:text-white"
                type="button"
                aria-label="Remove one"
                :disabled="entries.length === 0"
                @click="removeCounterEntry"
              >−</button>
              <button
                class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/5 text-xl leading-none text-ink transition-transform active:scale-95 disabled:opacity-40 dark:bg-white/10 dark:text-white"
                type="button"
                aria-label="Add one"
                @click="addCounterEntry"
              >+</button>
            </div>
          </div>
          <div v-if="entries.length > 0" class="mt-2 text-[14px] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]">
            {{ entries.length }} {{ entries.length === 1 ? 'entry' : 'entries' }} today
          </div>
        </template>

        <!-- boolean (multi) -->
        <template v-else-if="type === 'boolean'">
          <div class="flex items-center justify-between">
            <div class="text-[34px] font-semibold leading-none tracking-[-0.374px] tabular-nums text-ink dark:text-white">{{ entries.length }}</div>
            <div class="flex gap-2">
              <button
                class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/5 text-xl leading-none text-ink transition-transform active:scale-95 disabled:opacity-40 dark:bg-white/10 dark:text-white"
                type="button"
                aria-label="Remove last"
                :disabled="entries.length === 0"
                @click="removeEntryAt(entries.length - 1)"
              >−</button>
              <button
                class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/5 text-xl leading-none text-ink transition-transform active:scale-95 disabled:opacity-40 dark:bg-white/10 dark:text-white"
                type="button"
                aria-label="Add one"
                @click="appendEntry(true)"
              >+</button>
            </div>
          </div>
        </template>

        <!-- enum (multi) -->
        <template v-else-if="type === 'enum'">
          <div class="flex flex-wrap gap-2">
            <button
              v-for="option in enumOptions"
              :key="option.id"
              type="button"
              class="inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-[14px] tracking-[-0.224px] transition-transform active:scale-95 border-black/10 bg-white text-ink dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white"
              @click="appendEntry(option.id)"
            >
              <span v-if="option.emoji">{{ option.emoji }}</span>{{ option.label }}
            </button>
          </div>
        </template>

        <!-- rating (multi) -->
        <template v-else-if="type === 'rating'">
          <div class="flex items-center gap-1">
            <button
              v-for="n in maxRating"
              :key="n"
              type="button"
              class="px-0.5 text-[28px] leading-none transition-transform active:scale-90 text-black/15 dark:text-white/25"
              :aria-label="'Add ' + n + ' stars'"
              @click="appendEntry(n)"
            >★</button>
          </div>
        </template>

        <!-- datetime (multi) -->
        <template v-else-if="type === 'datetime'">
          <div class="flex items-center gap-2">
            <input class="w-full min-w-0 flex-1 rounded-[11px] border border-black/[0.12] bg-white px-4 text-[15px] text-ink outline-none placeholder:text-ink-muted focus:border-primary-focus focus:ring-2 focus:ring-primary-focus/20 dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white dark:placeholder:text-[#7a7a7a] h-11" type="datetime-local" v-model="appendDatetime" />
            <button class="inline-flex h-11 shrink-0 items-center justify-center rounded-full border border-primary px-5 text-[15px] leading-none text-primary transition-transform active:scale-95 dark:border-primary-dark dark:text-primary-dark" type="button" @click="appendDatetimeEntry">Add</button>
          </div>
        </template>

        <!-- date / time (multi) -->
        <template v-else-if="type === 'date'">
          <div class="flex items-center gap-2">
            <input class="w-full min-w-0 flex-1 rounded-[11px] border border-black/[0.12] bg-white px-4 text-[15px] text-ink outline-none placeholder:text-ink-muted focus:border-primary-focus focus:ring-2 focus:ring-primary-focus/20 dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white dark:placeholder:text-[#7a7a7a] h-11" type="date" v-model="appendDate" />
            <button class="inline-flex h-11 shrink-0 items-center justify-center rounded-full border border-primary px-5 text-[15px] leading-none text-primary transition-transform active:scale-95 dark:border-primary-dark dark:text-primary-dark" type="button" @click="appendDateEntry">Add</button>
          </div>
        </template>
        <template v-else-if="type === 'time'">
          <div class="flex items-center gap-2">
            <input class="w-full min-w-0 flex-1 rounded-[11px] border border-black/[0.12] bg-white px-4 text-[15px] text-ink outline-none placeholder:text-ink-muted focus:border-primary-focus focus:ring-2 focus:ring-primary-focus/20 dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white dark:placeholder:text-[#7a7a7a] h-11" type="time" v-model="appendTime" />
            <button class="inline-flex h-11 shrink-0 items-center justify-center rounded-full border border-primary px-5 text-[15px] leading-none text-primary transition-transform active:scale-95 dark:border-primary-dark dark:text-primary-dark" type="button" @click="appendTimeEntry">Add</button>
          </div>
        </template>

        <!-- number / duration (multi) -->
        <template v-else-if="type === 'number' || type === 'time-duration'">
          <div class="flex items-center gap-2">
            <input
              class="w-full min-w-0 flex-1 rounded-[11px] border border-black/[0.12] bg-white px-4 text-[15px] text-ink outline-none placeholder:text-ink-muted focus:border-primary-focus focus:ring-2 focus:ring-primary-focus/20 dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white dark:placeholder:text-[#7a7a7a] h-11"
              type="number"
              inputmode="decimal"
              v-model="appendNumber"
              :placeholder="type === 'time-duration' ? 'Minutes' : 'Value'"
              @keydown.enter.prevent="appendNumberEntry"
            />
            <button class="inline-flex h-11 shrink-0 items-center justify-center rounded-full border border-primary px-5 text-[15px] leading-none text-primary transition-transform active:scale-95 dark:border-primary-dark dark:text-primary-dark" type="button" @click="appendNumberEntry">Add</button>
          </div>
        </template>

        <!-- text / textarea (multi) -->
        <template v-else>
          <div class="flex items-center gap-2">
            <input
              class="w-full min-w-0 flex-1 rounded-[11px] border border-black/[0.12] bg-white px-4 text-[15px] text-ink outline-none placeholder:text-ink-muted focus:border-primary-focus focus:ring-2 focus:ring-primary-focus/20 dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white dark:placeholder:text-[#7a7a7a] h-11"
              type="text"
              v-model="appendText"
              placeholder="Add entry"
              @keydown.enter.prevent="appendTextEntry"
            />
            <button class="inline-flex h-11 shrink-0 items-center justify-center rounded-full border border-primary px-5 text-[15px] leading-none text-primary transition-transform active:scale-95 dark:border-primary-dark dark:text-primary-dark" type="button" @click="appendTextEntry">Add</button>
          </div>
        </template>

        <!-- Existing entries -->
        <div v-if="entries.length > 0 && type !== 'counter'" class="mt-3 flex flex-wrap gap-2">
          <span
            v-for="(entry, index) in entries"
            :key="index"
            class="inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white px-3.5 py-1.5 text-[14px] tracking-[-0.224px] text-ink dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white"
          >
            {{ formatEntryValue(tracker, entry) }}
            <button
              type="button"
              class="flex h-5 w-5 items-center justify-center rounded-full bg-black/10 text-[12px] leading-none text-ink-muted transition-colors hover:bg-black/20 dark:bg-white/15 dark:text-[#cccccc]"
              aria-label="Remove entry"
              @click="removeEntryAt(index)"
            >×</button>
          </span>
        </div>
      </template>

      <!-- Single value trackers -->
      <template v-else>
        <!-- boolean -->
        <template v-if="type === 'boolean'">
          <div class="flex items-center justify-between gap-4">
            <span class="text-[15px] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]">{{ boolValue ? 'Yes' : 'Not yet' }}</span>
            <button
              type="button"
              class="relative h-8 w-[52px] shrink-0 rounded-full p-0 transition-colors"
              :class="boolValue ? 'bg-primary dark:bg-primary-dark' : 'bg-black/15 dark:bg-white/20'"
              role="switch"
              :aria-checked="boolValue"
              :aria-label="tracker.name"
              @click="toggleBool"
            >
              <span
                class="absolute left-0.5 top-0.5 h-7 w-7 rounded-full bg-white ring-1 ring-black/10 transition-transform"
                :class="boolValue ? 'translate-x-5' : 'translate-x-0'"
              ></span>
            </button>
          </div>
        </template>

        <!-- counter -->
        <template v-else-if="type === 'counter'">
          <div class="flex items-center justify-between">
            <div>
              <div class="text-[34px] font-semibold leading-none tracking-[-0.374px] tabular-nums text-ink dark:text-white">{{ formatNumber(counterValue) }}</div>
              <div class="mt-1 text-[14px] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]">{{ tracker.unit || '' }}</div>
            </div>
            <div class="flex items-center gap-2">
              <button
                class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/5 text-xl leading-none text-ink transition-transform active:scale-95 disabled:opacity-40 dark:bg-white/10 dark:text-white"
                type="button"
                aria-label="Decrease"
                @click="adjustCounter(-1)"
              >−</button>
              <button
                class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/5 text-xl leading-none text-ink transition-transform active:scale-95 disabled:opacity-40 dark:bg-white/10 dark:text-white"
                type="button"
                aria-label="Increase"
                @click="adjustCounter(1)"
              >+</button>
            </div>
          </div>
        </template>

        <!-- number -->
        <template v-else-if="type === 'number'">
          <div class="flex items-center gap-2">
            <input
              class="w-full min-w-0 flex-1 rounded-[11px] border border-black/[0.12] bg-white px-4 text-[15px] text-ink outline-none placeholder:text-ink-muted focus:border-primary-focus focus:ring-2 focus:ring-primary-focus/20 dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white dark:placeholder:text-[#7a7a7a] h-11"
              type="number"
              inputmode="decimal"
              v-model="draftNumber"
              :step="tracker.config?.step || 'any'"
              placeholder="Enter value"
              @change="saveNumber"
              @keydown.enter.prevent="$event.target.blur()"
            />
            <span v-if="tracker.unit" class="shrink-0 text-[14px] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]">{{ tracker.unit }}</span>
          </div>
        </template>

        <!-- time duration -->
        <template v-else-if="type === 'time-duration'">
          <div class="flex items-center gap-2">
            <input
              class="w-full min-w-0 flex-1 rounded-[11px] border border-black/[0.12] bg-white px-4 text-[15px] text-ink outline-none placeholder:text-ink-muted focus:border-primary-focus focus:ring-2 focus:ring-primary-focus/20 dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white dark:placeholder:text-[#7a7a7a] h-11"
              type="number"
              inputmode="numeric"
              min="0"
              v-model="draftNumber"
              :placeholder="tracker.unit || 'Minutes'"
              @change="saveNumber"
              @keydown.enter.prevent="$event.target.blur()"
            />
            <span class="shrink-0 text-[14px] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]">{{ tracker.unit || 'min' }}</span>
          </div>
          <div class="mt-2 flex flex-wrap gap-2">
            <button
              v-for="minutes in durationPresets"
              :key="minutes"
              type="button"
              class="inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-[14px] tracking-[-0.224px] transition-transform active:scale-95"
              :class="Number(modelValue) === minutes ? 'border-primary bg-primary/10 text-primary dark:border-primary-dark dark:bg-primary-dark/15 dark:text-primary-dark' : 'border-black/10 bg-white text-ink dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white'"
              @click="saveDurationPreset(minutes)"
            >{{ minutes }}m</button>
          </div>
        </template>

        <!-- time -->
        <template v-else-if="type === 'time'">
          <input class="w-full min-w-0 flex-1 rounded-[11px] border border-black/[0.12] bg-white px-4 text-[15px] text-ink outline-none placeholder:text-ink-muted focus:border-primary-focus focus:ring-2 focus:ring-primary-focus/20 dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white dark:placeholder:text-[#7a7a7a] h-11" type="time" :value="modelValue || ''" @change="saveDirect" />
        </template>

        <!-- date -->
        <template v-else-if="type === 'date'">
          <input class="w-full min-w-0 flex-1 rounded-[11px] border border-black/[0.12] bg-white px-4 text-[15px] text-ink outline-none placeholder:text-ink-muted focus:border-primary-focus focus:ring-2 focus:ring-primary-focus/20 dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white dark:placeholder:text-[#7a7a7a] h-11" type="date" :value="modelValue || ''" @change="saveDirect" />
        </template>

        <!-- datetime -->
        <template v-else-if="type === 'datetime'">
          <input class="w-full min-w-0 flex-1 rounded-[11px] border border-black/[0.12] bg-white px-4 text-[15px] text-ink outline-none placeholder:text-ink-muted focus:border-primary-focus focus:ring-2 focus:ring-primary-focus/20 dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white dark:placeholder:text-[#7a7a7a] h-11" type="datetime-local" v-model="draftDatetime" @change="saveDatetime" />
        </template>

        <!-- enum -->
        <template v-else-if="type === 'enum'">
          <div class="flex flex-wrap gap-2">
            <button
              v-for="option in enumOptions"
              :key="option.id"
              type="button"
              class="inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-[14px] tracking-[-0.224px] transition-transform active:scale-95"
              :class="isEnumSelected(option.id) ? 'border-primary bg-primary/10 text-primary dark:border-primary-dark dark:bg-primary-dark/15 dark:text-primary-dark' : 'border-black/10 bg-white text-ink dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white'"
              @click="toggleEnum(option.id)"
            >
              <span v-if="option.emoji">{{ option.emoji }}</span>{{ option.label }}
            </button>
          </div>
        </template>

        <!-- rating -->
        <template v-else-if="type === 'rating'">
          <div class="flex items-center gap-1">
            <button
              v-for="n in maxRating"
              :key="n"
              type="button"
              class="px-0.5 text-[28px] leading-none transition-transform active:scale-90"
              :class="n <= ratingValue ? 'text-primary dark:text-primary-dark' : 'text-black/15 dark:text-white/25'"
              :aria-label="n + ' stars'"
              @click="setRating(n)"
            >★</button>
          </div>
        </template>

        <!-- text -->
        <template v-else-if="type === 'text'">
          <input
            class="w-full min-w-0 flex-1 rounded-[11px] border border-black/[0.12] bg-white px-4 text-[15px] text-ink outline-none placeholder:text-ink-muted focus:border-primary-focus focus:ring-2 focus:ring-primary-focus/20 dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white dark:placeholder:text-[#7a7a7a] h-11"
            type="text"
            v-model="draft"
            maxlength="500"
            placeholder="Write something"
            @blur="saveText"
            @keydown.enter.prevent="$event.target.blur()"
          />
        </template>

        <!-- textarea -->
        <template v-else-if="type === 'textarea'">
          <textarea
            class="w-full min-w-0 flex-1 rounded-[11px] border border-black/[0.12] bg-white px-4 text-[15px] text-ink outline-none placeholder:text-ink-muted focus:border-primary-focus focus:ring-2 focus:ring-primary-focus/20 dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white dark:placeholder:text-[#7a7a7a] min-h-[84px] resize-y py-2.5 leading-[1.5]"
            v-model="draft"
            maxlength="10000"
            placeholder="Write your thoughts"
            @blur="saveText"
          ></textarea>
        </template>
      </template>
    </div>
  `,
};
