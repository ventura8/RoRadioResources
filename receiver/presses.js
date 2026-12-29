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
/** When each button was pressed last; previous and next count as one, the station's. */
const lastStepAt = new Map();
const buttonOf = (name) => (name === 'favorite' || name === 'bookmark' ? name : 'station');
let lastStepId = 0;

/** The press a request is: its sender, request id and direction, or '' when it carries no id to tell a resend by. */
function pressKey(request, name) {
    return request && request.requestId ? `${request.senderId}/${request.requestId}/${name}` : '';
}

/**
 * Whether a press of `name` with `key` at `now` repeats one already stepped on: the same request within RETRY_MS, or any
 * press of that button within STEP_GAP_MS. A clock set back (the device synced its time) is no repeat.
 */
function isRepeat(name, key, now) {
    const within = (at, span) => now >= at && now - at < span;
    const resent = Boolean(key) && seenRequests.has(key) && within(seenRequests.get(key), RETRY_MS);
    return resent || within(lastStepAt.get(buttonOf(name)), STEP_GAP_MS);
}

/**
 * A press for the app: its name and number, numbered upwards, with what else it says (`more`), or {"skipped"} for a repeat.
 * "via" names the request that made it, for the on-device test (older apps read only step and stepId).
 */
function take(name, request, more) {
    const via = pressKey(request, name);
    const now = Date.now();
    const repeat = isRepeat(name, via, now);
    // Each resend starts a resend's time again: a controller resending for longer than RETRY_MS never steps twice.
    seenRequests.set(via, now);
    if (repeat) {
        return { skipped: name, via };
    }

    lastStepAt.set(buttonOf(name), now);
    lastStepId = Math.max(now, lastStepId + 1);
    return { ...more, step: name, stepId: lastStepId, via };
}

window.presses = { take };
}());
