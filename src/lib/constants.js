import data from '../data/calendarData.json'

export const YEAR = 2027
export const MONTHS = data.months
export const BUILTIN_HOLIDAYS = data.holidays
export const DOW = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']

// Holiday sub-types (shown as dots, same as the printed calendar)
export const HOLIDAY_TYPES = {
  bank: { label: 'Bank Holiday', color: '#1C6FD1' },
  public: { label: 'Public Holiday', color: '#D7263D' },
  mercantile: { label: 'Mercantile Holiday', color: '#7A55D6' },
}

// Event categories an admin can create
export const CATEGORIES = {
  holiday: { label: 'Holiday', color: '#D7263D' },
  conference: { label: 'Conference', color: '#F7931E' },
  deadline: { label: 'Deadline', color: '#E0457B' },
  workshop: { label: 'Workshop / Seminar', color: '#2BB3A3' },
  meeting: { label: 'Meeting', color: '#3FA34D' },
  other: { label: 'Other', color: '#4A5F84' },
}

export const colorOf = (ev) =>
  ev.category === 'holiday'
    ? HOLIDAY_TYPES[ev.types?.includes('public') ? 'public' : ev.types?.[0]]?.color ?? CATEGORIES.holiday.color
    : CATEGORIES[ev.category]?.color ?? CATEGORIES.other.color
