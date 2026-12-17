import { api } from '../api.js';
import TrackerControl from './TrackerControl.js';
import { store, notify, loadTrackers } from '../store.js';
import {
  TYPE_LABELS,
  TYPE_EMOJI,
  ICON_EMOJI,
  trackerEmoji,
  camelCaseId,
} from '../utils.js';

const { ref, reactive, computed, watch } = Vue;

function emptyForm() {
  return {
    name: '',
    id: '',
    type: 'boolean',
    category: 'General',
    description: '',
    icon: '',
    unit: '',
    allowMultipleEntries: false,
    maxEntriesPerDay: 0,
    required: false,
    showInDashboard: true,
    options: [
      { id: 'option1', label: 'Option 1', emoji: '😊', color: '#FFD54F' },
      { id: 'option2', label: 'Option 2', emoji: '😐', color: '#90A4AE' },
    ],
    allowMultipleSelection: false,
    maxRating: 5,
    step: 1,
    goal: '',
  };
}

export default {
  name: 'TrackersView',
  components: { TrackerControl },
  setup() {
    const showForm = ref(false);
    const editingId = ref(null);
    const idTouched = ref(false);
    const formError = ref('');
    const saving = ref(false);
    const form = reactive(emptyForm());
    const previewValue = ref(null);

    const isEditing = computed(() => Boolean(editingId.value));
    const typeOptions = computed(() => Object.entries(TYPE_LABELS).map(([value, label]) => ({ value, label })));
    const iconOptions = computed(() => Object.entries(ICON_EMOJI));

    const previewTracker = computed(() => {
      const config = {};
      if (form.type === 'enum') {
        config.options = form.options
          .map((option, index) => ({
            id: option.id || camelCaseId(option.label) || `option${index + 1}`,
            label: option.label || `Option ${index + 1}`,
            emoji: option.emoji || '',
            color: option.color || '#90A4AE',
          }));
        config.allowMultipleSelection = Boolean(form.allowMultipleSelection);
      }
      if (form.type === 'rating') config.maxRating = Number(form.maxRating) || 5;
      if (form.type === 'counter') config.step = Number(form.step) || 1;
      if (['counter', 'number', 'time-duration', 'rating'].includes(form.type) && Number(form.goal) > 0) {
        config.goal = Number(form.goal);
      }

      return {
        id: form.id || 'preview',
        name: form.name.trim() || 'Untitled tracker',
        description: form.description.trim(),
        icon: form.icon,
        category: form.category || 'General',
        type: form.type,
        unit: ['number', 'counter', 'time-duration'].includes(form.type) ? form.unit : '',
        allowMultipleEntries: Boolean(form.allowMultipleEntries),
        maxEntriesPerDay: form.allowMultipleEntries ? Number(form.maxEntriesPerDay) || 0 : 1,
        config,
      };
    });

    function setPreviewValue(value) {
      previewValue.value = value;
    }

    function resetForm() {
      Object.assign(form, emptyForm());
      previewValue.value = null;
      formError.value = '';
      idTouched.value = false;
    }

    function openCreate() {
      resetForm();
      editingId.value = null;
      showForm.value = true;
    }

    function openEdit(tracker) {
      resetForm();
      editingId.value = tracker.id;
      idTouched.value = true;
      Object.assign(form, {
        name: tracker.name || '',
        id: tracker.id,
        type: tracker.type,
        category: tracker.category || 'General',
        description: tracker.description || '',
        icon: tracker.icon || '',
        unit: tracker.unit || '',
        allowMultipleEntries: Boolean(tracker.allowMultipleEntries || tracker.multiple),
        maxEntriesPerDay: tracker.maxEntriesPerDay ?? (tracker.allowMultipleEntries ? 0 : 1),
        required: Boolean(tracker.required),
        showInDashboard: tracker.analytics?.showInDashboard !== false,
        options:
          tracker.type === 'enum' && tracker.config?.options?.length
            ? tracker.config.options.map((option) => ({ ...option }))
            : emptyForm().options,
        allowMultipleSelection: Boolean(tracker.config?.allowMultipleSelection),
        maxRating: tracker.config?.maxRating || 5,
        step: tracker.config?.step || 1,
        goal: tracker.config?.goal ?? '',
      });
      showForm.value = true;
    }

    function closeForm() {
      showForm.value = false;
      editingId.value = null;
    }

    watch(
      () => form.type,
      () => {
        previewValue.value = null;
      },
    );

    watch(
      () => form.name,
      (name) => {
        if (!isEditing.value && !idTouched.value) {
          form.id = camelCaseId(name);
        }
      },
    );

    function addOption() {
      form.options.push({
        id: `option${form.options.length + 1}`,
        label: `Option ${form.options.length + 1}`,
        emoji: '',
        color: '#90A4AE',
      });
    }

    function removeOption(index) {
      form.options.splice(index, 1);
    }

    function syncOptionIds() {
      form.options.forEach((option, index) => {
        if (!option.id) option.id = camelCaseId(option.label) || `option${index + 1}`;
      });
    }

    function buildPayload() {
      const payload = {
        id: form.id,
        name: form.name,
        type: form.type,
        category: form.category,
        description: form.description,
        icon: form.icon,
        unit: form.type === 'number' || form.type === 'counter' || form.type === 'time-duration' ? form.unit : '',
        allowMultipleEntries: form.allowMultipleEntries,
        maxEntriesPerDay: form.allowMultipleEntries ? Number(form.maxEntriesPerDay) || 0 : 1,
        required: form.required,
        analytics: { showInDashboard: form.showInDashboard },
        config: {},
      };

      if (form.type === 'enum') {
        syncOptionIds();
        payload.config.options = form.options.map((option) => ({
          id: option.id,
          label: option.label,
          emoji: option.emoji || '',
          color: option.color || '#90A4AE',
        }));
        payload.config.allowMultipleSelection = form.allowMultipleSelection;
      }
      if (form.type === 'rating') payload.config.maxRating = Number(form.maxRating) || 5;
      if (form.type === 'counter') payload.config.step = Number(form.step) || 1;
      if (['counter', 'number', 'time-duration', 'rating'].includes(form.type) && Number(form.goal) > 0) {
        payload.config.goal = Number(form.goal);
      }

      return payload;
    }

    async function submit() {
      formError.value = '';
      if (!form.name.trim()) {
        formError.value = 'Name is required';
        return;
      }
      if (!form.id.trim()) {
        formError.value = 'Id is required';
        return;
      }
      if (form.type === 'enum' && form.options.length === 0) {
        formError.value = 'Add at least one option';
        return;
      }

      saving.value = true;
      try {
        const payload = buildPayload();
        if (isEditing.value) {
          await api.updateTracker(editingId.value, payload);
          notify('Tracker updated');
        } else {
          await api.createTracker(payload);
          notify('Tracker created');
        }
        await loadTrackers();
        closeForm();
      } catch (error) {
        formError.value = error.message;
      } finally {
        saving.value = false;
      }
    }

    async function remove(tracker) {
      const confirmed = window.confirm(`Delete "${tracker.name}"? Existing recorded data will not be shown.`);
      if (!confirmed) return;
      try {
        await api.deleteTracker(tracker.id);
        await loadTrackers();
        notify('Tracker deleted');
      } catch (error) {
        notify(error.message, 'error');
      }
    }

    return {
      store,
      showForm,
      isEditing,
      editingId,
      form,
      formError,
      saving,
      typeOptions,
      iconOptions,
      openCreate,
      openEdit,
      closeForm,
      previewTracker,
      previewValue,
      setPreviewValue,
      addOption,
      removeOption,
      submit,
      remove,
      trackerEmoji,
      TYPE_LABELS,
      TYPE_EMOJI,
    };
  },
  template: `
    <div>
      <div class="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-[40px] font-semibold leading-[1.1] tracking-[-0.28px] text-ink dark:text-white">Trackers</h1>
          <p class="mt-1 text-[17px] leading-[1.47] tracking-[-0.374px] text-ink-muted dark:text-[#cccccc]">Define what you want to track</p>
        </div>
        <button
          class="inline-flex h-11 items-center justify-center rounded-full bg-primary px-5 text-[15px] leading-none text-white transition-transform active:scale-95 disabled:opacity-40"
          type="button"
          @click="openCreate"
        >+ New Tracker</button>
      </div>

      <div v-if="!store.trackersLoaded" class="grid grid-cols-1 gap-4">
        <div v-for="n in 4" :key="n" class="h-20 animate-pulse rounded-[18px] bg-black/5 dark:bg-white/10"></div>
      </div>

      <div v-else-if="store.trackers.length === 0" class="rounded-[18px] border border-hairline bg-white px-6 py-16 text-center dark:border-white/10 dark:bg-[#1d1d1f]">
        <h3 class="text-[28px] font-semibold leading-[1.14] tracking-[0.196px] text-ink dark:text-white">No trackers defined</h3>
        <p class="mt-2 text-[17px] leading-[1.47] tracking-[-0.374px] text-ink-muted dark:text-[#cccccc]">Create a tracker to start tracking your habits.</p>
      </div>

      <div v-else class="overflow-hidden rounded-[18px] border border-hairline bg-white dark:border-white/10 dark:bg-[#1d1d1f]">
        <div
          v-for="tracker in store.trackers"
          :key="tracker.id"
          class="flex items-center gap-4 border-b border-divider-soft px-6 py-4 last:border-b-0 dark:border-white/10"
        >
          <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] bg-primary/10 text-[20px] dark:bg-primary-dark/15">{{ trackerEmoji(tracker) }}</div>
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2 text-[17px] font-semibold leading-[1.24] tracking-[-0.374px] text-ink dark:text-white">
              <span>{{ tracker.name }}</span>
              <span class="inline-flex items-center rounded-full bg-black/5 px-2.5 py-1 text-[12px] font-normal tracking-[-0.12px] text-ink-muted dark:bg-white/10 dark:text-[#cccccc]">{{ TYPE_LABELS[tracker.type] }}</span>
              <span v-if="tracker.allowMultipleEntries" class="inline-flex items-center rounded-full bg-black/5 px-2.5 py-1 text-[12px] font-normal tracking-[-0.12px] text-ink-muted dark:bg-white/10 dark:text-[#cccccc]">Multiple</span>
            </div>
            <div class="mt-0.5 truncate text-[14px] leading-[1.43] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]">
              {{ tracker.id }} · {{ tracker.category }}<span v-if="tracker.unit"> · {{ tracker.unit }}</span>
            </div>
          </div>
          <div class="flex shrink-0 items-center gap-2">
            <button
              class="inline-flex h-10 items-center justify-center rounded-[11px] border-[3px] border-divider-soft bg-pearl px-4 text-[14px] leading-none tracking-[-0.224px] text-ink-soft transition-transform active:scale-95 dark:border-white/10 dark:bg-[#2a2a2c] dark:text-white"
              type="button"
              @click="openEdit(tracker)"
            >Edit</button>
            <button
              class="inline-flex h-10 items-center justify-center rounded-full bg-[#b3261e]/10 px-4 text-[14px] leading-none tracking-[-0.224px] text-[#b3261e] transition-transform active:scale-95 dark:bg-[#ff453a]/15 dark:text-[#ff6961]"
              type="button"
              @click="remove(tracker)"
            >Delete</button>
          </div>
        </div>
      </div>

      <div v-if="showForm" class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-sm sm:p-6" @click.self="closeForm">
        <div class="my-auto w-full max-w-[540px] rounded-[18px] border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-[#1d1d1f]">
          <h2 class="mb-4 text-[28px] font-semibold leading-[1.14] tracking-[-0.28px] text-ink dark:text-white">{{ isEditing ? 'Edit Tracker' : 'New Tracker' }}</h2>

          <div class="mb-5">
            <div class="mb-2 flex items-center justify-between">
              <span class="text-[12px] font-semibold uppercase leading-[1.29] tracking-[0.06em] text-ink-muted dark:text-[#cccccc]">Preview</span>
              <span class="text-[12px] tracking-[-0.12px] text-ink-muted dark:text-[#cccccc]">{{ TYPE_LABELS[form.type] }}</span>
            </div>
            <div class="rounded-[18px] border border-dashed border-hairline bg-pearl p-3 dark:border-white/15 dark:bg-[#2a2a2c]">
              <div class="pointer-events-auto flex flex-col gap-4 rounded-[18px] border border-hairline bg-white p-5 dark:border-white/10 dark:bg-[#1d1d1f]">
                <div class="flex items-start gap-3">
                  <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] bg-primary/10 text-[20px] dark:bg-primary-dark/15">{{ trackerEmoji(previewTracker) }}</div>
                  <div class="min-w-0 flex-1">
                    <div class="truncate text-[17px] font-semibold leading-[1.24] tracking-[-0.374px] text-ink dark:text-white">{{ previewTracker.name }}</div>
                    <div v-if="previewTracker.description" class="mt-0.5 text-[14px] leading-[1.43] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]">{{ previewTracker.description }}</div>
                  </div>
                </div>
                <TrackerControl
                  :tracker="previewTracker"
                  :model-value="previewValue"
                  @save="setPreviewValue"
                />
              </div>
            </div>
          </div>

          <div class="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
            <div class="mb-4">
              <label class="mb-1.5 block text-[14px] leading-[1.29] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]">Name</label>
              <input class="w-full rounded-[11px] border border-black/[0.12] bg-white px-4 text-[15px] text-ink outline-none placeholder:text-ink-muted focus:border-primary-focus focus:ring-2 focus:ring-primary-focus/20 dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white dark:placeholder:text-[#7a7a7a] h-11" type="text" v-model="form.name" placeholder="e.g. Water" maxlength="80" />
            </div>
            <div class="mb-4">
              <label class="mb-1.5 block text-[14px] leading-[1.29] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]">Id</label>
              <input
                class="w-full rounded-[11px] border border-black/[0.12] bg-white px-4 text-[15px] text-ink outline-none placeholder:text-ink-muted focus:border-primary-focus focus:ring-2 focus:ring-primary-focus/20 dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white dark:placeholder:text-[#7a7a7a] h-11 disabled:bg-black/5 disabled:text-ink-muted dark:disabled:bg-white/10 dark:disabled:text-[#cccccc]"
                type="text"
                v-model="form.id"
                :disabled="isEditing"
                placeholder="e.g. water"
                @input="idTouched = true"
              />
            </div>
          </div>

          <div class="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
            <div class="mb-4">
              <label class="mb-1.5 block text-[14px] leading-[1.29] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]">Type</label>
              <select class="w-full rounded-[11px] border border-black/[0.12] bg-white px-4 text-[15px] text-ink outline-none focus:border-primary-focus focus:ring-2 focus:ring-primary-focus/20 dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white h-11" v-model="form.type">
                <option v-for="option in typeOptions" :key="option.value" :value="option.value">
                  {{ option.label }}
                </option>
              </select>
            </div>
            <div class="mb-4">
              <label class="mb-1.5 block text-[14px] leading-[1.29] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]">Category</label>
              <input class="w-full rounded-[11px] border border-black/[0.12] bg-white px-4 text-[15px] text-ink outline-none placeholder:text-ink-muted focus:border-primary-focus focus:ring-2 focus:ring-primary-focus/20 dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white dark:placeholder:text-[#7a7a7a] h-11" type="text" v-model="form.category" placeholder="General" maxlength="40" />
            </div>
          </div>

          <div class="mb-4">
            <label class="mb-1.5 block text-[14px] leading-[1.29] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]">Description</label>
            <input class="w-full rounded-[11px] border border-black/[0.12] bg-white px-4 text-[15px] text-ink outline-none placeholder:text-ink-muted focus:border-primary-focus focus:ring-2 focus:ring-primary-focus/20 dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white dark:placeholder:text-[#7a7a7a] h-11" type="text" v-model="form.description" placeholder="Optional helper text" maxlength="200" />
          </div>

          <div class="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
            <div class="mb-4">
              <label class="mb-1.5 block text-[14px] leading-[1.29] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]">Icon</label>
              <select class="w-full rounded-[11px] border border-black/[0.12] bg-white px-4 text-[15px] text-ink outline-none focus:border-primary-focus focus:ring-2 focus:ring-primary-focus/20 dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white h-11" v-model="form.icon">
                <option value="">Auto (by type)</option>
                <option v-for="[key, emoji] in iconOptions" :key="key" :value="key">{{ emoji }} {{ key }}</option>
              </select>
            </div>
            <div class="mb-4" v-if="['number', 'counter', 'time-duration'].includes(form.type)">
              <label class="mb-1.5 block text-[14px] leading-[1.29] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]">Unit</label>
              <input class="w-full rounded-[11px] border border-black/[0.12] bg-white px-4 text-[15px] text-ink outline-none placeholder:text-ink-muted focus:border-primary-focus focus:ring-2 focus:ring-primary-focus/20 dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white dark:placeholder:text-[#7a7a7a] h-11" type="text" v-model="form.unit" placeholder="kg, glasses, min" maxlength="20" />
            </div>
          </div>

          <!-- Type-specific config -->
          <template v-if="form.type === 'enum'">
            <div class="mb-4">
              <label class="mb-1.5 block text-[14px] leading-[1.29] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]">Options</label>
              <div v-for="(option, index) in form.options" :key="index" class="mb-2 flex items-center gap-2">
                <input class="w-full rounded-[11px] border border-black/[0.12] bg-white px-4 text-[15px] text-ink outline-none placeholder:text-ink-muted focus:border-primary-focus focus:ring-2 focus:ring-primary-focus/20 dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white dark:placeholder:text-[#7a7a7a] h-11 w-14 px-2 text-center" type="text" v-model="option.emoji" placeholder="😊" maxlength="4" />
                <input class="w-full rounded-[11px] border border-black/[0.12] bg-white px-4 text-[15px] text-ink outline-none placeholder:text-ink-muted focus:border-primary-focus focus:ring-2 focus:ring-primary-focus/20 dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white dark:placeholder:text-[#7a7a7a] h-11 min-w-0 flex-1" type="text" v-model="option.label" placeholder="Label" maxlength="60" @input="option.id = option.id || ''" />
                <input class="w-full rounded-[11px] border border-black/[0.12] bg-white px-4 text-[15px] text-ink outline-none placeholder:text-ink-muted focus:border-primary-focus focus:ring-2 focus:ring-primary-focus/20 dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white dark:placeholder:text-[#7a7a7a] h-11 w-24 px-3" type="text" v-model="option.id" placeholder="id" maxlength="40" />
                <button class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/5 text-lg leading-none text-ink transition-transform active:scale-95 dark:bg-white/10 dark:text-white" type="button" aria-label="Remove option" @click="removeOption(index)">×</button>
              </div>
              <button
                class="mt-1 inline-flex h-10 items-center justify-center rounded-full border border-primary px-4 text-[14px] leading-none tracking-[-0.224px] text-primary transition-transform active:scale-95 dark:border-primary-dark dark:text-primary-dark"
                type="button"
                @click="addOption"
              >+ Add option</button>
            </div>
            <div class="mb-4">
              <label class="flex items-center gap-2 text-[14px] leading-[1.43] tracking-[-0.224px] text-ink dark:text-white">
                <input class="h-4 w-4 accent-primary dark:accent-primary-dark" type="checkbox" v-model="form.allowMultipleSelection" />
                Allow selecting multiple options
              </label>
            </div>
          </template>

          <div class="mb-4" v-if="form.type === 'rating'">
            <label class="mb-1.5 block text-[14px] leading-[1.29] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]">Maximum rating</label>
            <input class="w-full rounded-[11px] border border-black/[0.12] bg-white px-4 text-[15px] text-ink outline-none placeholder:text-ink-muted focus:border-primary-focus focus:ring-2 focus:ring-primary-focus/20 dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white dark:placeholder:text-[#7a7a7a] h-11" type="number" min="1" max="10" v-model.number="form.maxRating" />
          </div>

          <div class="mb-4" v-if="form.type === 'counter'">
            <label class="mb-1.5 block text-[14px] leading-[1.29] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]">Step</label>
            <input class="w-full rounded-[11px] border border-black/[0.12] bg-white px-4 text-[15px] text-ink outline-none placeholder:text-ink-muted focus:border-primary-focus focus:ring-2 focus:ring-primary-focus/20 dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white dark:placeholder:text-[#7a7a7a] h-11" type="number" min="0.1" step="any" v-model.number="form.step" />
          </div>

          <div class="mb-4" v-if="['counter', 'number', 'time-duration', 'rating'].includes(form.type)">
            <label class="mb-1.5 block text-[14px] leading-[1.29] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]">Daily goal (optional)</label>
            <input class="w-full rounded-[11px] border border-black/[0.12] bg-white px-4 text-[15px] text-ink outline-none placeholder:text-ink-muted focus:border-primary-focus focus:ring-2 focus:ring-primary-focus/20 dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white dark:placeholder:text-[#7a7a7a] h-11" type="number" min="0" step="any" v-model.number="form.goal" :placeholder="form.unit ? 'e.g. 8 ' + form.unit : 'e.g. 8'" />
          </div>

          <div class="mb-4">
            <label class="flex items-center gap-2 text-[14px] leading-[1.43] tracking-[-0.224px] text-ink dark:text-white">
              <input class="h-4 w-4 accent-primary dark:accent-primary-dark" type="checkbox" v-model="form.allowMultipleEntries" />
              Allow multiple entries per day
            </label>
          </div>

          <div class="mb-4" v-if="form.allowMultipleEntries">
            <label class="mb-1.5 block text-[14px] leading-[1.29] tracking-[-0.224px] text-ink-muted dark:text-[#cccccc]">Max entries per day (0 = unlimited)</label>
            <input class="w-full rounded-[11px] border border-black/[0.12] bg-white px-4 text-[15px] text-ink outline-none placeholder:text-ink-muted focus:border-primary-focus focus:ring-2 focus:ring-primary-focus/20 dark:border-white/15 dark:bg-[#2a2a2c] dark:text-white dark:placeholder:text-[#7a7a7a] h-11" type="number" min="0" v-model.number="form.maxEntriesPerDay" />
          </div>

          <div class="mb-4">
            <label class="flex items-center gap-2 text-[14px] leading-[1.43] tracking-[-0.224px] text-ink dark:text-white">
              <input class="h-4 w-4 accent-primary dark:accent-primary-dark" type="checkbox" v-model="form.showInDashboard" />
              Show in dashboard insights
            </label>
          </div>

          <div v-if="formError" class="mb-4 text-[14px] tracking-[-0.224px] text-[#b3261e] dark:text-[#ff6961]">{{ formError }}</div>

          <div class="flex items-center justify-end gap-2">
            <button class="inline-flex h-11 items-center justify-center rounded-full border border-primary px-5 text-[15px] leading-none text-primary transition-transform active:scale-95 disabled:opacity-40 dark:border-primary-dark dark:text-primary-dark" type="button" @click="closeForm" :disabled="saving">Cancel</button>
            <button class="inline-flex h-11 items-center justify-center rounded-full bg-primary px-5 text-[15px] leading-none text-white transition-transform active:scale-95 disabled:opacity-40" type="button" @click="submit" :disabled="saving">
              {{ saving ? 'Saving...' : isEditing ? 'Save changes' : 'Create tracker' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
};
