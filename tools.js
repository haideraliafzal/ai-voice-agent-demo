/**
 * tools.js
 * --------
 * The "business logic" the voice agent can call. Each function is a tool the
 * agent invokes by name with JSON arguments, and returns a plain JS object
 * that gets serialized back to the voice platform.
 *
 * Everything here is backed by in-memory mock data so the server runs with
 * zero external dependencies. Swap these bodies for real database / API calls
 * when you adapt this starter.
 */

'use strict';

// ---------------------------------------------------------------------------
// Mock data stores (reset every time the server restarts).
// ---------------------------------------------------------------------------

// Pretend availability calendar: date -> array of open time slots.
const availability = {
  '2026-07-01': ['09:00', '10:30', '14:00'],
  '2026-07-02': ['11:00', '15:30'],
  '2026-07-03': ['09:30', '13:00', '16:00'],
};

// Appointments booked during this server run.
const appointments = [];

// Mock order database keyed by order id.
const orders = {
  'ORD-1001': { status: 'shipped', eta: '2026-07-04', items: 2 },
  'ORD-1002': { status: 'processing', eta: '2026-07-08', items: 1 },
  'ORD-1003': { status: 'delivered', eta: '2026-06-20', items: 3 },
};

// ---------------------------------------------------------------------------
// Tool implementations. Each returns { ... } on success or { error } on
// failure, so the agent always gets a structured, speakable result.
// ---------------------------------------------------------------------------

/**
 * checkAvailability — return open appointment slots for a given date.
 * @param {{ date: string }} args - date in YYYY-MM-DD
 */
function checkAvailability(args = {}) {
  const { date } = args;
  if (!date) return { error: 'A date (YYYY-MM-DD) is required.' };

  const slots = availability[date];
  if (!slots || slots.length === 0) {
    return { date, available: false, slots: [], message: `No openings on ${date}.` };
  }
  return { date, available: true, slots };
}

/**
 * bookAppointment — reserve a slot if it is still available.
 * @param {{ date: string, time: string, name: string }} args
 */
function bookAppointment(args = {}) {
  const { date, time, name } = args;
  if (!date || !time || !name) {
    return { error: 'date, time, and name are all required to book.' };
  }

  const slots = availability[date] || [];
  if (!slots.includes(time)) {
    return {
      booked: false,
      message: `${time} on ${date} is not available. Offer another slot.`,
    };
  }

  // Remove the slot so it can't be double-booked, then record the appointment.
  availability[date] = slots.filter((s) => s !== time);
  const confirmationId = `APT-${String(appointments.length + 1).padStart(4, '0')}`;
  const appointment = { confirmationId, date, time, name };
  appointments.push(appointment);

  return { booked: true, ...appointment };
}

/**
 * lookupOrder — fetch the status of an order by id.
 * @param {{ orderId: string }} args
 */
function lookupOrder(args = {}) {
  const { orderId } = args;
  if (!orderId) return { error: 'An orderId is required.' };

  const order = orders[orderId.toUpperCase()];
  if (!order) {
    return { found: false, message: `No order found with id ${orderId}.` };
  }
  return { found: true, orderId: orderId.toUpperCase(), ...order };
}

// Registry the webhook uses to dispatch a tool call by name.
const toolRegistry = {
  checkAvailability,
  bookAppointment,
  lookupOrder,
};

module.exports = {
  toolRegistry,
  checkAvailability,
  bookAppointment,
  lookupOrder,
  // exported for inspection/testing
  _state: { availability, appointments, orders },
};
