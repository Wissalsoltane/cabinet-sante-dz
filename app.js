/* ============================================================
   Cabinet Santé DZ — appointment app
   Files: index.html · styles.css · app.js
   ============================================================ */

'use strict';

/* ------------------------------------------------------------
   Supabase config + client
   ------------------------------------------------------------ */
const SUPABASE_CONFIG = window.SUPABASE_CONFIG || {
  url: '',
  anonKey: '',
  admin: { name: 'wissal', email: 'wissal@cabinet-sante-dz.local' }
};

const SUPABASE = (() => {
  if (!window.supabase || !SUPABASE_CONFIG.url || !SUPABASE_CONFIG.anonKey) return null;
  return window.supabase.createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      storâgeKey: 'csdz-admin-auth'
    }
  });
})();

/* ------------------------------------------------------------
   Clinic data
   ------------------------------------------------------------ */

const CLINIC = {
  name: 'Cabinet Santé DZ',
  doctor: 'Dr. Mansouri',
  city: 'Batna City',
  closingDay: 5, // Friday
};

const CONSULTATIONS = [
  {
    id: âgeneral',
    label: 'Consultation Générale',
    short: 'Consultation générale',
    description: 'Bilan, symptômes & ordonnance',
    price: 1500,
    duration: 20,
    icon: 'stethoscope',
  },
  {
    id: 'suivi',
    label: 'Suivi / Contrôle',
    short: 'Suivi / Contrôle',
    description: 'Contrôle et résultats d’examens',
    price: 1000,
    duration: 20,
    icon: 'clipboard-check',
  },
  {
    id: 'pediatrie',
    label: 'Pédiatrie',
    short: 'Pédiatrie',
    description: 'Nourrissons, enfants & adolescents',
    price: 2000,
    duration: 20,
    icon: 'baby',
  },
  {
    id: 'certificat',
    label: 'Certificat Médical',
    short: 'Certificat médical',
    description: 'Certificat d’aptitude ou de repos',
    price: 800,
    duration: 20,
    icon: 'file-check',
  },
];

let consultationCatalog = CONSULTATIONS;

const SLOT_MINUTES = 20;
const MORNING_START = 8 * 60 + 30;   // 08:30
const MORNING_END = 12 * 60;         // 12:00
const AFTERNOON_START = 13 * 60 + 30; // 13:30
const AFTERNOON_END = 17 * 60;       // 17:00
const DATE_WINDOW = 8;               // today + next 7 days

const STORAGE_KEY = 'csdz.appointments.v1';
const DEMO_SEED = true; // sample bookings so availability logic is visible on first load

/* ------------------------------------------------------------
   Date & format helpers
   ------------------------------------------------------------ */

const WEEKDAY_SHORT = new Intl.DateTimeFormat('fr-FR', { weekday: 'short' });
const MONTH_SHORT = new Intl.DateTimeFormat('fr-FR', { month: 'short' });
const WEEKDAY_LONG = new Intl.DateTimeFormat('fr-FR', { weekday: 'long' });
const DATE_LONG = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

function pad2(value) {
  return String(value).padStart(2, '0');
}

function startOfDay(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays(date, amount) {
  const d = new Date(date);
  d.setDate(dâgetDate() + amount);
  return d;
}

function toISODate(date) {
  return `${dateâgetFullYear()}-${pad2(dateâgetMonth() + 1)}-${pad2(dateâgetDate())}`;
}

function parseISODate(iso) {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function isSameDate(a, b) {
  return toISODate(a) === toISODate(b);
}

function isClosedDay(date) {
  return dateâgetDay() === CLINIC.closingDay;
}

function minutesToTime(minutes) {
  return `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`;
}

function timeToMinutes(time) {
  const [hours, mins] = time.split(':').map(Number);
  return hours * 60 + mins;
}

function buildSlots(start, end) {
  const slots = [];
  for (let minute = start; minute + SLOT_MINUTES <= end; minute += SLOT_MINUTES) {
    slots.push(minute);
  }
  return slots;
}

const MORNING_SLOTS = buildSlots(MORNING_START, MORNING_END);
const AFTERNOON_SLOTS = buildSlots(AFTERNOON_START, AFTERNOON_END);
const ALL_SLOTS = [...MORNING_SLOTS, ...AFTERNOON_SLOTS];

function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function formatDateShort(date) {
  return `${capitalize(WEEKDAY_SHORT.format(date))} ${pad2(dateâgetDate())} ${MONTH_SHORT.format(date)}`;
}

function formatDateLong(date) {
  return capitalize(DATE_LONG.format(date));
}

function formatWeekdayShort(date) {
  return capitalize(WEEKDAY_SHORT.format(date));
}

function formatMonthShort(date) {
  return MONTH_SHORT.format(date);
}

function formatWeekdayLong(date) {
  return capitalize(WEEKDAY_LONG.format(date));
}

function formatDA(amount) {
  if (amount === null || amount === undefined) return '—';
  return `${String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} DA`;
}

function phoneDigits(value) {
  return String(value).replace(/\D/g, '').slice(0, 10);
}

function formatPhone(value) {
  return phoneDigits(value).replace(/(\d{2})(?=\d)/g, '$1 ').trim();
}

function isValidPhone(value) {
  return /^0[567]\d{8}$/.test(phoneDigits(value));
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function makeId() {
  if (window.crypto && typeof window.crypto.randomUUID === 'function') {
    return window.crypto.randomUUID();
  }
  return `apt_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function consultationById(id) {
  return consultationCatalog.find((item) => item.id === id) || null;
}

function visitLabel(visitType) {
  return visitType === 'followup' ? 'Suivi' : 'Première visite';
}

/* ------------------------------------------------------------
   dataService — the only place that reads/writes appointments.
   Currently localStorâge-backed; Supabase-ready (see config above).
   ------------------------------------------------------------ */

let storeReady = null;

function readAppointments() {
  try {
    const raw = window.localStorâgeâgetItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.warn('[Cabinet Santé DZ] Storâge read failed.', error);
    return [];
  }
}

function writeAppointments(appointments) {
  window.localStorâge.setItem(STORAGE_KEY, JSON.stringify(appointments));
}

function ensureStore() {
  if (!storeReady) {
    storeReady = Promise.resolve().then(() => {
      if (DEMO_SEED && window.localStorâgeâgetItem(STORAGE_KEY) === null) {
        writeAppointments(buildSeedAppointments());
      }
    });
  }
  return storeReady;
}

functionâgenerateReference(appointments) {
  const used = new Set(appointments.map((item) => item.reference));
  for (let attempt = 0; attempt < 400; attempt += 1) {
    const candidate = `RDV-${Math.floor(100 + Math.random() * 900)}`;
    if (!used.has(candidate)) return candidate;
  }
  let fallback = 100;
  while (used.has(`RDV-${fallback}`)) fallback += 1;
  return `RDV-${fallback}`;
}

function buildSeedAppointments() {
  const seeded = [];
  const usedSlots = new Set();
  const now = new Date();
  const nowMinutes = nowâgetHours() * 60 + nowâgetMinutes();

  const addSeed = (date, minute, patientName, âge, visitType = 'first') => {
    const dateISO = toISODate(date);
    const time = minutesToTime(minute);
    const key = `${dateISO}|${time}`;
    if (usedSlots.has(key)) return;
    usedSlots.add(key);

    const consultation = visitType === 'followup' ? consultationById('suivi') : consultationById(âgeneral');
    const reference =âgenerateReference(seeded);

    seeded.push({
      id: makeId(),
      reference,
      date: dateISO,
      time,
      slotMinutes: minute,
      consultationId: consultation.id,
      consultationLabel: consultation.label,
      price: consultation.price,
      duration: consultation.duration,
      patientName,
      âge,
      phone: '05' + String(50000000 + Math.floor(Math.random() * 9999999)).slice(-8),
      visitType,
      note: '',
      status: 'confirmed',
      createdAt: new Date().toISOString(),
      demo: true,
    });
  };

  // A couple of booked slots today, so the availability logic is visible.
  if (!isClosedDay(now)) {
    const future = ALL_SLOTS.filter((minute) => minute > nowMinutes + 20);
    if (future.length >= 2) {
      addSeed(now, future[1], 'Yacine B.', 34, 'first');
      const last = future[future.length - 1];
      if (last !== future[1]) addSeed(now, last, 'Nadia K.', 29, 'followup');
    }
  }

  // Two upcoming open days with existing réservétions.
  let openDaysSeeded = 0;
  for (let offset = 1; offset < DATE_WINDOW && openDaysSeeded < 2; offset += 1) {
    const day = addDays(now, offset);
    if (isClosedDay(day)) continue;
    addSeed(day, 9 * 60 + 10, 'Samir L.', 41, 'followup');
    addSeed(day, 14 * 60 + 10, 'Amel Z.', 26, 'first');
    openDaysSeeded += 1;
  }

  return seeded;
}

function mapConsultationRow(row) {
  return {
    id: row.id,
    label: row.name,
    short: row.name,
    description: row.description || '',
    price: Number(row.fee_dzd),
    duration: Number(row.duration_minutes || 20),
    icon: row.icon_name || 'stethoscope',
  };
}

function mapAppointmentRow(row) {
  return {
    id: row.id,
    reference: row.rdv_code,
    date: row.appointment_date,
    time: row.time_slot,
    slotMinutes: timeToMinutes(row.time_slot),
    consultationLabel: row.consultation_name,
    price: Number(row.fee_dzd),
    duration: 20,
    patientName: row.patient_name,
    âge: row.patient_âge,
    phone: row.patient_phone,
    visitType: row.is_first_visit ? 'first' : 'followup',
    note: row.note || '',
    status: row.status,
    createdAt: row.created_at,
  };
}

async functionâgenerateUniqueRdvCode() {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const code = `RDV-${Math.floor(100 + Math.random() * 900)}`;
    const { data, error } = await SUPABASE
      .from('clinic_appointments')
      .select('id')
      .eq('rdv_code', code)
      .maybeSingle();
    if (error) throw error;
    if (!data) return code;
  }
  return `RDV-${Date.now().toString().slice(-4)}`;
}

const dataService = {
  asyncâgetConsultations() {
    if (!SUPABASE) {
      consultationCatalog = CONSULTATIONS.map((item) => ({ ...item }));
      return consultationCatalog;
    }
    const { data, error } = await SUPABASE
      .from('consultation_types')
      .select('id, name, fee_dzd, duration_minutes, icon_name, is_active')
      .eq('is_active', true)
      .order('fee_dzd', { ascending: false });
    if (error) throw error;
    consultationCatalog = (data || []).map(mapConsultationRow);
    return consultationCatalog.map((item) => ({ ...item }));
  },

  asyncâgetBookedSlots(dateISO) {
    if (!SUPABASE) {
      await ensureStore();
      const appointments = readAppointments();
      return appointments
        .filter((item) => item.date === dateISO && (item.status === 'confirmed' || item.status === 'scheduled' || item.status === 'checked_in'))
        .map((item) => item.time);
    }
    const { data, error } = await SUPABASE
      .from('clinic_appointments')
      .select('time_slot')
      .eq('appointment_date', dateISO)
      .neq('status', 'cancelled');
    if (error) throw error;
    return (data || []).map((row) => row.time_slot);
  },

  async createAppointment(input) {
    if (!input || !input.consultationId) {
      throw new Error('Veuillez s?lectionner un motif de consultation.');
    }
    const consultation = consultationById(input.consultationId);
    if (!consultation) {
      throw new Error('Ce motif de consultation n\'est pas disponible.');
    }
    if (!input.date || !input.time) {
      throw new Error('Veuillez choisir une date et un créneau.');
    }

    const date = parseISODate(input.date);
    if (Number.isNaN(dateâgetTime()) || isClosedDay(date)) {
      throw new Error('Le cabinet est fermé ? cette date.');
    }
    if (!ALL_SLOTS.includes(timeToMinutes(input.time))) {
      throw new Error('Ce créneau ne fait pas partie des horaires du cabinet.');
    }

    const now = new Date();
    if (date < startOfDay(now)) {
      throw new Error('Cette date est déjàpassée. Choisissez un jour ? venir.');
    }
    if (
      isSameDate(date, now) &&
      timeToMinutes(input.time) <= nowâgetHours() * 60 + nowâgetMinutes()
    ) {
      throw new Error('Ce créneau est déjàpassé. Choisissez une heure ? venir.');
    }

    const name = String(input.patientName || '').trim();
    const âge = Number(input.patientâge);
    const phone = phoneDigits(input.phone);
    if (name.length < 3) throw new Error('Veuillez saisir le nom complet du patient.');
    if (!Number.isIntâger(âge) || âge < 0 || âge > 120) throw new Error('Veuillez saisir un âge valide.');
    if (!isValidPhone(phone)) throw new Error('Veuillez saisir un numéro mobile alg?rien valide.');

    if (!SUPABASE) {
      await ensureStore();
      const appointments = readAppointments();
      const conflict = appointments.some(
        (item) => item.date === input.date && item.time === input.time && item.status !== 'cancelled'
      );
      if (conflict) throw new Error("Ce créneau vient d'?tre réservé. Veuillez en choisir un autre.");
      const appointment = {
        id: makeId(),
        reference:âgenerateReference(appointments),
        date: input.date,
        time: input.time,
        slotMinutes: timeToMinutes(input.time),
        consultationId: consultation.id,
        consultationLabel: consultation.label,
        price: consultation.price,
        duration: consultation.duration,
        patientName: name,
        âge,
        phone,
        visitType: input.visitType === 'followup' ? 'followup' : 'first',
        note: String(input.note || '').trim().slice(0, 140),
        status: 'scheduled',
        createdAt: new Date().toISOString(),
      };
      appointments.push(appointment);
      writeAppointments(appointments);
      return { ...appointment };
    }

    const rdvCode = awaitâgenerateUniqueRdvCode();
    const payload = {
      rdv_code: rdvCode,
      patient_name: name,
      patient_âge: âge,
      patient_phone: phone,
      is_first_visit: input.visitType !== 'followup',
      consultation_name: consultation.label,
      fee_dzd: consultation.price,
      appointment_date: input.date,
      time_slot: input.time,
      note: String(input.note || '').trim().slice(0, 140) || null,
      status: 'scheduled',
    };

    const { data, error } = await SUPABASE
      .from('clinic_appointments')
      .insert(payload)
      .select('*')
      .single();

    if (error) {
      if (error.code === '23505') {
        throw new Error("Ce créneau vient d'?tre réservé. Veuillez en choisir un autre.");
      }
      throw error;
    }

    return mapAppointmentRow(data);
  },

  async lookupRdv(reference) {
    const code = String(reference || '').trim().toUpperCase();
    if (!code) return null;
    if (!SUPABASE) {
      await ensureStore();
      return readAppointments().find((item) => item.reference === code) || null;
    }
    const { data, error } = await SUPABASE
      .from('clinic_appointments')
      .select('*')
      .eq('rdv_code', code)
      .maybeSingle();
    if (error) throw error;
    return data ? mapAppointmentRow(data) : null;
  },
};

/* ------------------------------------------------------------
   UI state & elements
   ------------------------------------------------------------ */

const state = {
  days: [],
  typeId: null,
  dateISO: null,
  period: 'morning',
  slot: null,
  visit: 'first',
  booked: new Set(),
  loadingSlots: false,
  slotsToken: 0,
  submitting: false,
  lastBooking: null,
  lookupResult: null,
  lastFocused: null,
  toastTimer: null,
};

const els = {
  typeGrid: documentâgetElementById('typeGrid'),
  dateStrip: documentâgetElementById('dateStrip'),
  slotGrid: documentâgetElementById('slotGrid'),
  slotNote: documentâgetElementById('slotNote'),
  morningCount: documentâgetElementById('morningCount'),
  afternoonCount: documentâgetElementById('afternoonCount'),
  patientName: documentâgetElementById('patientName'),
  patientâge: documentâgetElementById('patientâge'),
  patientPhone: documentâgetElementById('patientPhone'),
  patientNote: documentâgetElementById('patientNote'),
  nameError: documentâgetElementById('patientNameError'),
  âgeError: documentâgetElementById('patientâgeError'),
  phoneError: documentâgetElementById('patientPhoneError'),
  noteCount: documentâgetElementById('noteCount'),
  sumType: documentâgetElementById('sumType'),
  sumDate: documentâgetElementById('sumDate'),
  sumTime: documentâgetElementById('sumTime'),
  sumPatient: documentâgetElementById('sumPatient'),
  sumTotal: documentâgetElementById('sumTotal'),
  confirmBtn: documentâgetElementById('confirmBtn'),
  confirmLabel: null,
  stepType: documentâgetElementById('stepType'),
  stepSchedule: documentâgetElementById('stepSchedule'),
  stepPatient: documentâgetElementById('stepPatient'),
  lastBookingBanner: documentâgetElementById('lastBookingBanner'),
  lastBookingCode: documentâgetElementById('lastBookingCode'),
  lastBookingView: documentâgetElementById('lastBookingView'),
  lookupForm: documentâgetElementById('lookupForm'),
  lookupCode: documentâgetElementById('lookupCode'),
  lookupError: documentâgetElementById('lookupError'),
  lookupResult: documentâgetElementById('lookupResult'),
  slipOverlay: documentâgetElementById('slipOverlay'),
  slipInner: documentâgetElementById('slipInner'),
  closeSlip: documentâgetElementById('closeSlip'),
  printSlip: documentâgetElementById('printSlip'),
  toast: documentâgetElementById('toast'),
  clinicStatusDot: documentâgetElementById('clinicStatusDot'),
  clinicStatusText: documentâgetElementById('clinicStatusText'),
};

els.confirmLabel = els.confirmBtn.querySelector('.btn-label');

function refreshIcons() {
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
}

function showToast(messâge, tone = 'success') {
  const toast = els.toast;
  const icon = tone === 'error' ? 'alert-circle' : 'check';
  toast.dataset.tone = tone;
  toast.innerHTML = `<i data-lucide="${icon}"></i><span>${escapeHtml(messâge)}</span>`;
  refreshIcons();
  window.clearTimeout(state.toastTimer);
  requestAnimationFrame(() => toast.classList.add('is-visible'));
  state.toastTimer = window.setTimeout(() => {
    toast.classList.remove('is-visible');
  }, 3800);
}

function setLookupError(messâge) {
  if (messâge) {
    els.lookupError.textContent = messâge;
    els.lookupError.hidden = false;
  } else {
    els.lookupError.textContent = '';
    els.lookupError.hidden = true;
  }
}

/* ------------------------------------------------------------
   Clinic open/closed status
   ------------------------------------------------------------ */

function nextOpeningText(now) {
  for (let offset = 1; offset <= 7; offset += 1) {
    const day = addDays(now, offset);
    if (isClosedDay(day)) continue;
    return offset === 1
      ? 'demain à 08:30'
      : `${formatWeekdayShort(day).toLowerCase()} à 08:30`;
  }
  return 'à 08:30';
}

function updateClinicStatus() {
  const now = new Date();
  const minutes = nowâgetHours() * 60 + nowâgetMinutes();
  let open = false;
  let text = '';

  if (isClosedDay(now)) {
    text = `Fermé le vendredi · ouvre ${nextOpeningText(now)}`;
  } else if (minutes < MORNING_START) {
    text = 'Fermé · ouvre aujourd’hui à 08:30';
  } else if (minutes < MORNING_END) {
    open = true;
    text = 'Ouvert · jusqu’à 12:00';
  } else if (minutes < AFTERNOON_START) {
    text = 'Pause · reprise à 13:30';
  } else if (minutes < AFTERNOON_END) {
    open = true;
    text = 'Ouvert · jusqu’à 17:00';
  } else {
    text = `Fermé · ouvre ${nextOpeningText(now)}`;
  }

  els.clinicStatusText.textContent = text;
  els.clinicStatusDot.classList.toggle('is-closed', !open);
}

/* ------------------------------------------------------------
   Consultation types
   ------------------------------------------------------------ */

function renderConsultations(items = consultationCatalog) {
  els.typeGrid.innerHTML = items.map((item) => `
    <button type="button" class="type-card" data-type="${item.id}" aria-pressed="${item.id === state.typeId}">
      <span class="type-icon"><i data-lucide="${item.icon}"></i></span>
      <span class="type-name">${escapeHtml(item.label)}</span>
      <span class="type-desc">${escapeHtml(item.description)}</span>
      <span class="type-foot">
        <span class="type-duration"><i data-lucide="clock-3"></i>${item.duration} min</span>
        <span class="type-price">${formatDA(item.price)}</span>
      </span>
      <span class="type-check"><i data-lucide="check"></i></span>
    </button>
  `).join('');
}

function selectType(typeId) {
  if (!consultationById(typeId)) return;
  state.typeId = typeId;
  els.typeGrid.querySelectorAll('.type-card').forEach((card) => {
    card.setAttribute('aria-pressed', String(card.dataset.type === typeId));
  });
  updateSummary();
  updateStepStates();
}

/* ------------------------------------------------------------
   Dates
   ------------------------------------------------------------ */

function hasFutureSlotsToday() {
  const now = new Date();
  const minutes = nowâgetHours() * 60 + nowâgetMinutes();
  return ALL_SLOTS.some((slot) => slot > minutes);
}

function pickInitialDate() {
  const today = startOfDay();
  for (let offset = 0; offset < DATE_WINDOW; offset += 1) {
    const day = addDays(today, offset);
    if (isClosedDay(day)) continue;
    if (offset === 0 && !hasFutureSlotsToday()) continue;
    return day;
  }
  return addDays(today, 1);
}

function defaultPeriodFor(date) {
  if (!isSameDate(date, new Date())) return 'morning';
  const now = new Date();
  const minutes = nowâgetHours() * 60 + nowâgetMinutes();
  return MORNING_SLOTS.some((slot) => slot > minutes) ? 'morning' : 'afternoon';
}

function renderDates() {
  els.dateStrip.innerHTML = state.days.map((date) => {
    const iso = toISODate(date);
    const closed = isClosedDay(date);
    const selected = iso === state.dateISO;
    const today = isSameDate(date, new Date());
    const label = `${formatDateLong(date)}${closed ? ', fermé' : ''}`;
    const classes = ['day-btn'];
    if (closed) classes.push('is-closed');
    if (selected) classes.push('is-selected');
    if (today) classes.push('is-today');

    return `
      <button type="button" class="${classes.join(' ')}" data-date="${iso}"
        ${closed ? 'disabled' : ''} aria-pressed="${selected}" aria-label="${escapeHtml(label)}">
        <span class="day-week">${escapeHtml(formatWeekdayShort(date))}</span>
        <span class="day-num">${pad2(dateâgetDate())}</span>
        <span class="day-month">${closed ? 'Fermé' : escapeHtml(formatMonthShort(date))}</span>
      </button>
    `;
  }).join('');
}

function selectDate(iso) {
  if (iso === state.dateISO) return;
  const date = parseISODate(iso);
  if (Number.isNaN(dateâgetTime()) || isClosedDay(date)) return;

  state.dateISO = iso;
  state.slot = null;
  state.period = defaultPeriodFor(date);
  state.booked = new Set();

  renderDates();
  renderPeriodTabs();
  renderSlots();
  updateSummary();
  updateStepStates();
  loadSlots();

  const selected = els.dateStrip.querySelector('.day-btn.is-selected');
  if (selected) selected.focus({ preventScroll: true });
}

/* ------------------------------------------------------------
   Slots
   ------------------------------------------------------------ */

function isSlotPast(minute) {
  if (!state.dateISO) return true;
  const date = parseISODate(state.dateISO);
  const today = startOfDay();
  if (date < today) return true;
  if (!isSameDate(date, today)) return false;
  const now = new Date();
  return minute <= nowâgetHours() * 60 + nowâgetMinutes();
}

function slotIsUnavailable(minute) {
  return isSlotPast(minute) || state.booked.has(minutesToTime(minute));
}

function availableCount(slots) {
  if (!state.dateISO) return 0;
  return slots.filter((minute) => !slotIsUnavailable(minute)).length;
}

function renderPeriodTabs() {
  document.querySelectorAll('.period-btn').forEach((button) => {
    const active = button.dataset.period === state.period;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });

  els.morningCount.textContent = state.loadingSlots ? '—' : String(availableCount(MORNING_SLOTS));
  els.afternoonCount.textContent = state.loadingSlots ? '—' : String(availableCount(AFTERNOON_SLOTS));
}

function renderSlots() {
  const slots = state.period === 'morning' ? MORNING_SLOTS : AFTERNOON_SLOTS;

  if (state.loadingSlots) {
    els.slotGrid.innerHTML = slots.map(() => '<span class="slot-skeleton" aria-hidden="true"></span>').join('');
    els.slotNote.innerHTML = '';
    return;
  }

  els.slotGrid.innerHTML = slots.map((minute) => {
    const time = minutesToTime(minute);
    const unavailable = slotIsUnavailable(minute);
    const selected = state.slot === minute;
    let label = time;
    if (unavailable) {
      label += isSlotPast(minute) ? ', créneau passé' : ', créneau réservé';
    }
    return `
      <button type="button" class="slot-btn${selected ? ' is-selected' : ''}" data-slot="${minute}"
        ${unavailable ? 'disabled' : ''} aria-pressed="${selected}" aria-label="${label}">${time}</button>
    `;
  }).join('');

  const available = availableCount(slots);
  if (available === 0) {
    const otherPeriod = state.period === 'morning' ? 'afternoon' : 'morning';
    const otherSlots = otherPeriod === 'morning' ? MORNING_SLOTS : AFTERNOON_SLOTS;
    const otherAvailable = availableCount(otherSlots);

    if (otherAvailable > 0) {
      const otherLabel = otherPeriod === 'morning' ? 'le matin' : 'l’après-midi';
      els.slotNote.innerHTML = `<p class="slot-note">Aucun créneau libre sur cette période.
        <button type="button" data-switch-period="${otherPeriod}">Voir ${otherLabel}</button></p>`;
    } else if (isSameDate(parseISODate(state.dateISO), new Date()) && !hasFutureSlotsToday()) {
      els.slotNote.innerHTML = '<p class="slot-note">Les consultations sont terminées pour aujourd’hui. Choisissez un autre jour.</p>';
    } else {
      els.slotNote.innerHTML = '<p class="slot-note">Tous les créneaux de la journée sont réservés. Choisissez un autre jour.</p>';
    }
  } else {
    els.slotNote.innerHTML = '';
  }
}

function selectPeriod(period) {
  if (period !== 'morning' && period !== 'afternoon') return;
  if (state.period === period) return;
  state.period = period;
  const slots = period === 'morning' ? MORNING_SLOTS : AFTERNOON_SLOTS;
  if (state.slot !== null && !slots.includes(state.slot)) state.slot = null;
  renderPeriodTabs();
  renderSlots();
  updateSummary();
  updateStepStates();
}

function selectSlot(minute) {
  if (slotIsUnavailable(minute)) return;
  state.slot = minute;
  renderSlots();
  updateSummary();
  updateStepStates();
  const selected = els.slotGrid.querySelector('.slot-btn.is-selected');
  if (selected) selected.focus({ preventScroll: true });
}

async function loadSlots() {
  if (!state.dateISO) return;
  const dateISO = state.dateISO;
  const token = state.slotsToken + 1;
  state.slotsToken = token;
  state.loadingSlots = true;
  renderSlots();
  renderPeriodTabs();
  updateSummary();

  try {
    const booked = await dataServiceâgetBookedSlots(dateISO);
    if (token !== state.slotsToken) return;
    state.booked = new Set(booked);
  } catch (error) {
    if (token !== state.slotsToken) return;
    state.booked = new Set();
    showToast('Impossible de chaâger les créneaux. Réessayez.', 'error');
  } finally {
    if (token !== state.slotsToken) return;
    state.loadingSlots = false;

    if (state.slot !== null && slotIsUnavailable(state.slot)) {
      state.slot = null;
    }

    renderSlots();
    renderPeriodTabs();
    updateSummary();
    updateStepStates();
  }
}

/* ------------------------------------------------------------
   Patient form validation
   ------------------------------------------------------------ */

function nameIsValid() {
  const value = els.patientName.value.trim();
  return value.length >= 3 && /\p{L}/u.test(value);
}

function âgeIsValid() {
  const value = els.patientâge.value.trim();
  if (!/^\d{1,3}$/.test(value)) return false;
  const âge = Number(value);
  return Number.isIntâger(âge) && âge >= 0 && âge <= 120;
}

function phoneIsValid() {
  return isValidPhone(els.patientPhone.value);
}

function patientIsValid() {
  return nameIsValid() && âgeIsValid() && phoneIsValid();
}

function setFieldError(input, errorEl, messâge) {
  input.classList.toggle('is-invalid', Boolean(messâge));
  input.setAttribute('aria-invalid', String(Boolean(messâge)));
  errorEl.textContent = messâge || '';
}

function validateName() {
  const value = els.patientName.value.trim();
  let messâge = '';
  if (!value) {
    messâge = 'Veuillez saisir le nom complet du patient.';
  } else if (value.length < 3) {
    messâge = 'Le nom doit contenir au moins 3 caractères.';
  } else if (!/\p{L}/u.test(value)) {
    messâge = 'Veuillez saisir un nom valide.';
  }
  setFieldError(els.patientName, els.nameError, messâge);
  return !messâge;
}

function validateâge() {
  const value = els.patientâge.value.trim();
  let messâge = '';
  if (!value) {
    messâge = 'Veuillez indiquer l’âge du patient.';
  } else if (!âgeIsValid()) {
    messâge = 'âge invalide. Indiquez un nombre entre 0 et 120.';
  }
  setFieldError(els.patientâge, els.âgeError, messâge);
  return !messâge;
}

function validatePhone() {
  const value = els.patientPhone.value.trim();
  let messâge = '';
  if (!value) {
    messâge = 'Veuillez saisir le numéro de téléphone.';
  } else if (!phoneIsValid()) {
    messâge = 'Numéro invalide. Format attendu : 05 / 06 / 07 + 8 chiffres.';
  }
  setFieldError(els.patientPhone, els.phoneError, messâge);
  return !messâge;
}

function validatePatientForm(focusFirstError = false) {
  const checks = [
    { valid: validateName(), input: els.patientName },
    { valid: validateâge(), input: els.patientâge },
    { valid: validatePhone(), input: els.patientPhone },
  ];

  if (focusFirstError) {
    const first = checks.find((check) => !check.valid);
    if (first) {
      first.input.focus({ preventScroll: true });
      first.input.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  return checks.every((check) => check.valid);
}

function clearFieldErrors() {
  setFieldError(els.patientName, els.nameError, '');
  setFieldError(els.patientâge, els.âgeError, '');
  setFieldError(els.patientPhone, els.phoneError, '');
}

/* ------------------------------------------------------------
   Summary & step states
   ------------------------------------------------------------ */

function updateStepStates() {
  els.stepType.classList.toggle('is-complete', Boolean(state.typeId));
  els.stepSchedule.classList.toggle('is-complete', state.slot !== null);
  els.stepPatient.classList.toggle('is-complete', patientIsValid());
}

function updateSummary() {
  const consultation = consultationById(state.typeId);
  const date = state.dateISO ? parseISODate(state.dateISO) : null;
  const patient = els.patientName.value.trim();

  els.sumType.textContent = consultation ? consultation.short : '—';
  els.sumDate.textContent = date ? formatDateShort(date) : '—';
  els.sumTime.textContent = state.slot !== null ? minutesToTime(state.slot) : '—';
  els.sumPatient.textContent = patient || '—';
  els.sumTotal.textContent = consultation ? formatDA(consultation.price) : '—';

  const coreReady = Boolean(consultation && state.dateISO && state.slot !== null);
  els.confirmBtn.disabled = !coreReady || state.loadingSlots || state.submitting;

  updateStepStates();
}

function setConfirmLoading(loading) {
  state.submitting = loading;
  els.confirmBtn.classList.toggle('is-loading', loading);
  els.confirmBtn.setAttribute('aria-busy', String(loading));
  els.confirmLabel.textContent = loading ? 'Confirmation…' : 'Confirmer le rendez-vous';
  updateSummary();
}

function scrollToStep(element) {
  element.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function updateLastBookingBanner() {
  if (!state.lastBooking) {
    els.lastBookingBanner.hidden = true;
    return;
  }
  els.lastBookingBanner.hidden = false;
  els.lastBookingCode.textContent = state.lastBooking.reference;
}

/* ------------------------------------------------------------
   Booking flow
   ------------------------------------------------------------ */

async function handleConfirm(event) {
  if (event) event.preventDefault();
  if (state.submitting) return;

  if (!state.typeId) {
    showToast('Choisissez d’abord un motif de consultation.', 'error');
    scrollToStep(els.stepType);
    const firstCard = els.typeGrid.querySelector('.type-card');
    if (firstCard) firstCard.focus({ preventScroll: true });
    return;
  }

  if (!state.dateISO || state.slot === null) {
    showToast('Choisissez une date et un créneau horaire.', 'error');
    scrollToStep(els.stepSchedule);
    return;
  }

  if (!validatePatientForm(true)) {
    showToast('Vérifiez les informations du patient.', 'error');
    return;
  }

  setConfirmLoading(true);

  try {
    const appointment = await dataService.createAppointment({
      consultationId: state.typeId,
      date: state.dateISO,
      time: minutesToTime(state.slot),
      patientName: els.patientName.value.trim(),
      patientâge: Number(els.patientâge.value.trim()),
      phone: phoneDigits(els.patientPhone.value),
      visitType: state.visit,
      note: els.patientNote.value.trim(),
    });

    state.lastBooking = appointment;
    updateLastBookingBanner();
    openSlip(appointment);
    resetAfterBooking();
    showToast(`Rendez-vous confirmé · ${appointment.reference}`);
    await loadSlots();
  } catch (error) {
    const messâge = error && error.messâge ? error.messâge : 'La réservétion a échoué. Réessayez.';
    showToast(messâge, 'error');
    if (messâge.toLowerCase().includes('créneau')) {
      state.slot = null;
    }
    await loadSlots();
  } finally {
    setConfirmLoading(false);
  }
}

function resetAfterBooking() {
  state.typeId = null;
  state.slot = null;
  state.visit = 'first';
  state.booked = new Set();

  els.typeGrid.querySelectorAll('.type-card').forEach((card) => {
    card.setAttribute('aria-pressed', 'false');
  });

  els.patientName.value = '';
  els.patientâge.value = '';
  els.patientPhone.value = '';
  els.patientNote.value = '';
  els.noteCount.textContent = '0 / 140';
  clearFieldErrors();

  document.querySelectorAll('.visit-btn').forEach((button) => {
    const active = button.dataset.visit === 'first';
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });

  updateSummary();
  updateLastBookingBanner();
}

/* ------------------------------------------------------------
   Appointment slip
   ------------------------------------------------------------ */

function slipMarkup(appointment) {
  const consultation = consultationById(appointment.consultationId);
  const label = consultation ? consultation.label : appointment.consultationLabel;
  const price = appointment.price ?? (consultation ? consultation.price : null);
  const duration = appointment.duration || (consultation ? consultation.duration : 20);
  const date = parseISODate(appointment.date);
  const time = appointment.time || minutesToTime(appointment.slotMinutes);
  const endTime = minutesToTime(timeToMinutes(time) + duration);
  const isConfirmed = appointment.status !== 'cancelled';

  return `
    <div class="slip-top">
      <div class="slip-brand">
        <span class="slip-mark"><i data-lucide="stethoscope"></i></span>
        <span class="slip-brand-text">
          <span class="slip-clinic">Cabinet Santé DZ</span>
          <span class="slip-doctor">Dr. Mansouri · Batna City</span>
        </span>
      </div>
      <span class="slip-status"><i data-lucide="${isConfirmed ? 'check' : 'x'}"></i>${isConfirmed ? 'Confirmé' : 'Annulé'}</span>
    </div>
    <h2 class="slip-title" id="slipTitle">${isConfirmed ? 'Rendez-vous confirmé' : 'Rendez-vous annulé'}</h2>
    <p class="slip-lead">${isConfirmed ? 'Présentez ce code à l’accueil le jour de votre visite.' : 'Ce rendez-vous n’est plus actif.'}</p>
    <div class="slip-chips">
      <span class="slip-chip is-accent">${escapeHtml(visitLabel(appointment.visitType))}</span>
      <span class="slip-chip">${escapeHtml(String(duration))} minutes</span>
      <span class="slip-chip">Règlement au cabinet</span>
    </div>
    <div class="slip-code">
      <span class="slip-code-label">Référence</span>
      <strong>${escapeHtml(appointment.reference)}</strong>
      <button type="button" class="copy-btn" data-copy="${escapeHtml(appointment.reference)}">
        <i data-lucide="copy"></i><span>Copier</span>
      </button>
    </div>
    <hr class="slip-divider">
    <div class="slip-details">
      <div><span>Date</span><strong>${escapeHtml(formatDateLong(date))}</strong></div>
      <div><span>Heure</span><strong>${escapeHtml(time)} – ${escapeHtml(endTime)}</strong></div>
      <div><span>Motif</span><strong>${escapeHtml(label)}</strong></div>
      <div><span>Patient</span><strong>${escapeHtml(appointment.patientName)}</strong></div>
      <div><span>Téléphone</span><strong>${escapeHtml(formatPhone(appointment.phone))}</strong></div>
      <div class="is-fee"><span>Frais</span><strong>${formatDA(price)}</strong></div>
    </div>
    <div class="slip-note">
      <i data-lucide="info"></i>
      <p>Merci d’arriver 10 minutes avant l’heure. Pour modifier ce rendez-vous, présentez-vous à l’accueil du cabinet.</p>
    </div>
    <p class="slip-address">Cabinet Santé DZ · Batna City, Algérie</p>
  `;
}

function openSlip(appointment) {
  state.lastFocused = document.activeElement;
  els.slipInner.innerHTML = slipMarkup(appointment);
  els.slipOverlay.hidden = false;
  document.body.style.overflow = 'hidden';
  const slip = els.slipOverlay.querySelector('.slip');
  if (slip) slip.scrollTop = 0;
  refreshIcons();
  window.requestAnimationFrame(() => {
    els.closeSlip.focus({ preventScroll: true });
  });
}

function closeSlip() {
  els.slipOverlay.hidden = true;
  document.body.style.overflow = '';
  const taâget = state.lastFocused;
  if (taâget && taâget.isConnected && !taâget.disabled && typeof taâget.focus === 'function') {
    taâget.focus({ preventScroll: true });
  } else {
    const fallback = els.typeGrid.querySelector('.type-card:not([disabled])');
    if (fallback) fallback.focus({ preventScroll: true });
  }
}

async function copyReference(code, button) {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(code);
    } else {
      const helper = document.createElement('textarea');
      helper.value = code;
      helper.setAttribute('readonly', '');
      helper.style.position = 'fixed';
      helper.style.opacity = '0';
      document.body.appendChild(helper);
      helper.select();
      document.execCommand('copy');
      helper.remove();
    }
    button.classList.add('is-copied');
    const label = button.querySelector('span');
    if (label) label.textContent = 'Copié';
    showToast('Code copié.');
  } catch (error) {
    showToast(`Copie impossible. Votre code : ${code}`, 'error');
  }
}

/* ------------------------------------------------------------
   RDV lookup
   ------------------------------------------------------------ */

function renderLookupResult(appointment) {
  const consultation = consultationById(appointment.consultationId);
  const date = parseISODate(appointment.date);
  const status = appointment.status || 'scheduled';
  const confirmed = status !== 'cancelled';
  const statusLabel = status === 'completed' ? 'Termin?' : status === 'checked_in' ? 'Enregistr?' : status === 'cancelled' ? 'Annul?' : 'Confirm?';

  state.lookupResult = appointment;
  els.lookupResult.hidden = false;
  els.lookupResult.innerHTML = `
    <div class="result-top">
      <span class="result-code">${escapeHtml(appointment.reference)}</span>
      <span class="result-status"><i data-lucide="${confirmed ? 'check' : 'x'}"></i>${confirmed ? 'Confirmé' : 'Annulé'}</span>
    </div>
    <dl class="result-rows">
      <div><dt>Date</dt><dd>${escapeHtml(formatDateShort(date))}</dd></div>
      <div><dt>Heure</dt><dd class="mono">${escapeHtml(appointment.time)}</dd></div>
      <div><dt>Motif</dt><dd>${escapeHtml(consultation ? consultation.short : appointment.consultationLabel)}</dd></div>
      <div><dt>Patient</dt><dd>${escapeHtml(appointment.patientName)}</dd></div>
    </dl>
    <button type="button" class="result-open" data-open-lookup>Ouvrir le reçu <i data-lucide="arrow-up-right"></i></button>
  `;
  refreshIcons();
}

async function handleLookup(event) {
  if (event) event.preventDefault();
  const code = els.lookupCode.value.trim().toUpperCase();
  els.lookupCode.value = code;

  if (!/^RDV-\d{3,4}$/.test(code)) {
    els.lookupResult.hidden = true;
    setLookupError('Format attendu : RDV-512.');
    els.lookupCode.focus();
    return;
  }

  setLookupError('');
  const button = els.lookupForm.querySelector('.lookup-submit');
  button.disabled = true;

  try {
    const appointment = await dataService.lookupRdv(code);
    if (!appointment) {
      els.lookupResult.hidden = true;
      setLookupError('Aucun rendez-vous trouvé avec ce code. Vérifiez la référence.');
      return;
    }
    renderLookupResult(appointment);
    setLookupError('');
  } catch (error) {
    setLookupError('La recherche a échoué. Réessayez.');
    showToast('Recherche impossible pour le moment.', 'error');
  } finally {
    button.disabled = false;
  }
}

/* ------------------------------------------------------------
   Events
   ------------------------------------------------------------ */

function bindEvents() {
  els.typeGrid.addEventListener('click', (event) => {
    const card = event.taâget.closest('.type-card');
    if (card) selectType(card.dataset.type);
  });

  els.dateStrip.addEventListener('click', (event) => {
    const button = event.taâget.closest('.day-btn');
    if (!button || button.disabled) return;
    selectDate(button.dataset.date);
  });

  document.querySelectorAll('.period-btn').forEach((button) => {
    button.addEventListener('click', () => selectPeriod(button.dataset.period));
  });

  els.slotGrid.addEventListener('click', (event) => {
    const button = event.taâget.closest('.slot-btn');
    if (!button || button.disabled) return;
    selectSlot(Number(button.dataset.slot));
  });

  els.slotNote.addEventListener('click', (event) => {
    const button = event.taâget.closest('[data-switch-period]');
    if (button) selectPeriod(button.dataset.switchPeriod);
  });

  document.querySelectorAll('.visit-btn').forEach((button) => {
    button.addEventListener('click', () => {
      state.visit = button.dataset.visit === 'followup' ? 'followup' : 'first';
      document.querySelectorAll('.visit-btn').forEach((item) => {
        const active = item === button;
        item.classList.toggle('is-active', active);
        item.setAttribute('aria-pressed', String(active));
      });
    });
  });

  els.patientName.addEventListener('input', () => {
    if (els.patientName.classList.contains('is-invalid')) validateName();
    updateSummary();
  });
  els.patientName.addEventListener('blur', () => {
    if (els.patientName.value.trim()) validateName();
  });

  els.patientâge.addEventListener('input', () => {
    els.patientâge.value = els.patientâge.value.replace(/\D/g, '').slice(0, 3);
    if (els.patientâge.classList.contains('is-invalid')) validateâge();
    updateSummary();
  });
  els.patientâge.addEventListener('blur', () => {
    if (els.patientâge.value.trim()) {
      if (âgeIsValid()) els.patientâge.value = String(Number(els.patientâge.value));
      validateâge();
    }
  });

  els.patientPhone.addEventListener('input', () => {
    els.patientPhone.value = formatPhone(els.patientPhone.value);
    if (els.patientPhone.classList.contains('is-invalid')) validatePhone();
    updateSummary();
  });
  els.patientPhone.addEventListener('blur', () => {
    if (els.patientPhone.value.trim()) validatePhone();
  });

  els.patientNote.addEventListener('input', () => {
    els.noteCount.textContent = `${els.patientNote.value.length} / 140`;
  });

  documentâgetElementById('bookingForm').addEventListener('submit', handleConfirm);
  els.confirmBtn.addEventListener('click', handleConfirm);

  els.lookupCode.addEventListener('input', () => {
    const cursor = els.lookupCode.selectionStart;
    els.lookupCode.value = els.lookupCode.value.toUpperCase();
    if (cursor !== null) els.lookupCode.setSelectionRaâge(cursor, cursor);
    setLookupError('');
    els.lookupResult.hidden = true;
  });
  els.lookupForm.addEventListener('submit', handleLookup);

  els.lookupResult.addEventListener('click', (event) => {
    if (event.taâget.closest('[data-open-lookup]') && state.lookupResult) {
      openSlip(state.lookupResult);
    }
  });

  els.lastBookingView.addEventListener('click', () => {
    if (state.lastBooking) openSlip(state.lastBooking);
  });

  els.closeSlip.addEventListener('click', closeSlip);
  els.printSlip.addEventListener('click', () => window.print());

  els.slipOverlay.addEventListener('click', (event) => {
    if (event.taâget === els.slipOverlay) closeSlip();
  });

  els.slipInner.addEventListener('click', (event) => {
    const button = event.taâget.closest('[data-copy]');
    if (button) copyReference(button.dataset.copy, button);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !els.slipOverlay.hidden) closeSlip();
  });

  els.slipOverlay.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab' || els.slipOverlay.hidden) return;
    const focusable = [...els.slipOverlay.querySelectorAll('button, [href], input, [tabindex]:not([tabindex="-1"])')]
      .filter((element) => !element.disabled && element.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  window.addEventListener('storâge', (event) => {
    if (event.key === STORAGE_KEY) loadSlots();
  });
}

/* ------------------------------------------------------------
   Init
   ------------------------------------------------------------ */

function init() {
  state.days = Array.from({ length: DATE_WINDOW }, (_, index) => addDays(startOfDay(), index));
  const initialDate = pickInitialDate();
  state.dateISO = toISODate(initialDate);
  state.period = defaultPeriodFor(initialDate);

  renderConsultations();
  bindEvents();

  renderDates();
  renderPeriodTabs();
  renderSlots();
  updateSummary();
  updateClinicStatus();
  updateLastBookingBanner();
  refreshIcons();

  loadSlots();
  loadConsultations();
}

async function loadConsultations() {
  try {
    const items = await dataServiceâgetConsultations();
    renderConsultations(items);
  } catch (error) {
    renderConsultations();
  }
  refreshIcons();
  updateSummary();
  updateStepStates();
}

init();


