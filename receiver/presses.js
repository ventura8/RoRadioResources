// Copyright 2026 Sergiu Alexandrescu
// One press is one step: what the page tells the app about a press, and which presses are only a repeat of the last one.
// Loaded by receiver/index.html before receiver.js.
(function presses() {
'use strict';

/*
 * A device's controller sends again a jump it got no answer to, with the same request id, and a
 * press could fire twice within a moment: one tap on the Pixel Tablet's next went seven stations on (2026-11-14). A
 * request id seen within RETRY_MS is the same press, and a step within STEP_GAP_MS of the last one is the same press
 * too. A request id counts for a few seconds only, and 0 (or none) not at all: the tablet's own media bar sends every
 * press with the same request id, and a remembered id took every later previous / next for the first one's repeat
 * (one previous worked, then nothing, 2026-11-14). A resend is the same direction too, and comes within RETRY_MS:
 * next, then previous a moment later with the bar's one request id, is two presses (Greptile, #43).
 */
const STEP_GAP_MS = 600;
const RETRY_MS = 1500;

const seenRequests = new Map();
/** When each button was pressed last and what for; previous and next count as one, the station's. */
const lastSteps = new Map();
const buttonOf = (name) => (name === 'favorite' || name === 'bookmark' ? name : 'station');
let lastStepId = 0;

/** The press a request is: its sender, request id and direction, or '' when it carries no id to tell a resend by. */
function pressKey(request, name) {
    return request && request.requestId ? `${request.senderId}/${request.requestId}/${name}` : '';
}

/**
 * Whether a press at `now` repeats one already stepped on: the same request (`via`) within RETRY_MS, or a press of that
 * button for the same (`wanted`) within STEP_GAP_MS. A clock set back (the device synced its time) is no repeat.
 */
function isRepeat({ name, via, wanted }, now) {
    const within = (at, span) => now >= at && now - at < span;
    const resent = Boolean(via) && seenRequests.has(via) && within(seenRequests.get(via), RETRY_MS);
    const last = lastSteps.get(buttonOf(name));
    return resent || (last?.wanted === wanted && within(last.at, STEP_GAP_MS));
}

/**
 * A press for the app: its name and number, numbered upwards, with what else it says (`more`), or {"skipped"} for a repeat.
 * "via" names the request that made it, for the on-device test (older apps read only step and stepId). A favorite or
 * bookmark press asks for a state (`more.on`) of a station or a song (`about`, not told to the app): one that asks for
 * something else (an undo, the next song) is a new press however soon it comes. A previous or next has neither.
 */
function take(name, request, { about = '', ...more } = {}) {
    const via = pressKey(request, name);
    const now = Date.now();
    const wanted = `${more.on} ${about}`;
    const repeat = isRepeat({ name, via, wanted }, now);
    // Each resend starts a resend's time again: a controller resending for longer than RETRY_MS never steps twice.
    seenRequests.set(via, now);
    if (repeat) {
        return { skipped: name, via };
    }

    lastSteps.set(buttonOf(name), { at: now, wanted });
    lastStepId = Math.max(now, lastStepId + 1);
    return { ...more, step: name, stepId: lastStepId, via };
}

window.presses = { take };
}());
