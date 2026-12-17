import { api } from '../api.js';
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
  };
}

export default {
  name: 'TrackersView',
  setup() {
    const showForm = ref(false);
    const editingId = ref(null);
    const idTouched = ref(false);
    const formError = ref('');
    const saving = ref(false);
    const form = reactive(emptyForm());

    const isEditing = computed(() => Boolean(editingId.value));
    const typeOptions = computed(() => Object.entries(TYPE_LABELS).map(([value, label]) => ({ value, label })));
    const iconOptions = computed(() => Object.entries(ICON_EMOJI));

    function resetForm() {
      Object.assign(form, emptyForm());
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
      });
      showForm.value = true;
    }

    function closeForm() {
      showForm.value = false;
      editingId.value = null;
    }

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
      <div class="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 class="page-heading">Trackers</h1>
          <p class="page-subtitle">Define what you want to track</p>
        </div>
        <button class="btn" type="button" @click="openCreate">+ New Tracker</button>
      </div>

      <div v-if="!store.trackersLoaded" class="placeholder-grid">
        <div v-for="n in 4" :key="n" class="skeleton" style="height: 80px;"></div>
      </div>

      <div v-else-if="store.trackers.length === 0" class="empty-state card">
        <h3>No trackers defined</h3>
        <p>Create a tracker to start tracking your habits.</p>
      </div>

      <div v-else class="card" style="overflow: hidden;">
        <div v-for="tracker in store.trackers" :key="tracker.id" class="manage-row">
          <div class="tracker-icon">{{ trackerEmoji(tracker) }}</div>
          <div class="min-w-0 flex-1">
            <div class="tracker-title">
              {{ tracker.name }}
              <span class="type-badge">{{ TYPE_LABELS[tracker.type] }}</span>
              <span v-if="tracker.allowMultipleEntries" class="type-badge">Multiple</span>
            </div>
            <div class="tracker-description">
              {{ tracker.id }} · {{ tracker.category }}<span v-if="tracker.unit"> · {{ tracker.unit }}</span>
            </div>
          </div>
          <button class="btn btn-secondary" type="button" @click="openEdit(tracker)">Edit</button>
          <button class="btn btn-danger" type="button" @click="remove(tracker)">Delete</button>
        </div>
      </div>

      <div v-if="showForm" class="modal-backdrop" @click.self="closeForm">
        <div class="modal">
          <h2 class="modal-title">{{ isEditing ? 'Edit Tracker' : 'New Tracker' }}</h2>

          <div class="form-grid">
            <div class="form-row">
              <label class="field-label">Name</label>
              <input class="input" type="text" v-model="form.name" placeholder="e.g. Water" maxlength="80" />
            </div>
            <div class="form-row">
              <label class="field-label">Id</label>
              <input
                class="input"
                type="text"
                v-model="form.id"
                :disabled="isEditing"
                placeholder="e.g. water"
                @input="idTouched = true"
              />
            </div>
          </div>

          <div class="form-grid">
            <div class="form-row">
              <label class="field-label">Type</label>
              <select class="select" v-model="form.type">
                <option v-for="option in typeOptions" :key="option.value" :value="option.value">
                  {{ option.label }}
                </option>
              </select>
            </div>
            <div class="form-row">
              <label class="field-label">Category</label>
              <input class="input" type="text" v-model="form.category" placeholder="General" maxlength="40" />
            </div>
          </div>

          <div class="form-row">
            <label class="field-label">Description</label>
            <input class="input" type="text" v-model="form.description" placeholder="Optional helper text" maxlength="200" />
          </div>

          <div class="form-grid">
            <div class="form-row">
              <label class="field-label">Icon</label>
              <select class="select" v-model="form.icon">
                <option value="">Auto (by type)</option>
                <option v-for="[key, emoji] in iconOptions" :key="key" :value="key">{{ emoji }} {{ key }}</option>
              </select>
            </div>
            <div class="form-row" v-if="['number', 'counter', 'time-duration'].includes(form.type)">
              <label class="field-label">Unit</label>
              <input class="input" type="text" v-model="form.unit" placeholder="kg, glasses, min" maxlength="20" />
            </div>
          </div>

          <!-- Type-specific config -->
          <template v-if="form.type === 'enum'">
            <div class="form-row">
              <label class="field-label">Options</label>
              <div v-for="(option, index) in form.options" :key="index" class="flex gap-2 mb-2 items-center">
                <input class="input" style="width: 56px; text-align: center;" type="text" v-model="option.emoji" placeholder="😊" maxlength="4" />
                <input class="input" type="text" v-model="option.label" placeholder="Label" maxlength="60" @input="option.id = option.id || ''" />
                <input class="input" style="width: 84px;" type="text" v-model="option.id" placeholder="id" maxlength="40" />
                <button class="icon-btn" type="button" aria-label="Remove option" @click="removeOption(index)">×</button>
              </div>
              <button class="btn btn-secondary" type="button" @click="addOption">+ Add option</button>
            </div>
            <div class="form-row">
              <label class="checkbox-row">
                <input type="checkbox" v-model="form.allowMultipleSelection" />
                Allow selecting multiple options
              </label>
            </div>
          </template>

          <div class="form-row" v-if="form.type === 'rating'">
            <label class="field-label">Maximum rating</label>
            <input class="input" type="number" min="1" max="10" v-model.number="form.maxRating" />
          </div>

          <div class="form-row" v-if="form.type === 'counter'">
            <label class="field-label">Step</label>
            <input class="input" type="number" min="0.1" step="any" v-model.number="form.step" />
          </div>

          <div class="form-row">
            <label class="checkbox-row">
              <input type="checkbox" v-model="form.allowMultipleEntries" />
              Allow multiple entries per day
            </label>
          </div>

          <div class="form-row" v-if="form.allowMultipleEntries">
            <label class="field-label">Max entries per day (0 = unlimited)</label>
            <input class="input" type="number" min="0" v-model.number="form.maxEntriesPerDay" />
          </div>

          <div class="form-row">
            <label class="checkbox-row">
              <input type="checkbox" v-model="form.showInDashboard" />
              Show in dashboard insights
            </label>
          </div>

          <div v-if="formError" class="text-sm mb-3" style="color: var(--red)">{{ formError }}</div>

          <div class="flex justify-end gap-2">
            <button class="btn btn-secondary" type="button" @click="closeForm" :disabled="saving">Cancel</button>
            <button class="btn" type="button" @click="submit" :disabled="saving">
              {{ saving ? 'Saving...' : isEditing ? 'Save changes' : 'Create tracker' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
};
