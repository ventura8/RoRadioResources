// Copyright 2026 Sergiu Alexandrescu
// What the cast screen says about the stream, and how it spares the screen it stands on: a ring over the cover while
// the station loads or buffers, two bars while it is paused; and after five minutes with nothing pressed the page dims
// and its content wanders a little (class "resting"), so a cover that stands for hours does not burn into a television.
// The signs and the dimming are drawn by receiver/index.html's styles. Loaded there before receiver.js.
(function playState() {
'use strict';

/** The page dims after this long with no station started, paused or resumed and no touch. A new song does not count. */
const REST_AFTER_MS = 300000;
/** What each sign says to a screen reader; a state without a sign says nothing. */
const LABELS = { loading: 'Loading', paused: 'Paused' };
/** The page's word for each player state that has one. */
const SIGNED = { BUFFERING: 'loading', PAUSED: 'paused', PLAYING: 'playing' };

/** "idle" (no station), "loading", "playing" or "paused". */
let state = 'idle';
let restTimer = null;

/** The page at full brightness, and its time to dim started again while a station is on screen. */
function wake() {
    clearTimeout(restTimer);
    document.body.classList.remove('resting');
    if (state !== 'idle') {
        restTimer = setTimeout(() => document.body.classList.add('resting'), REST_AFTER_MS);
    }
}

/** Shows the sign of `next`. A pause, a resume and the station's end wake the page; a moment of buffering does not. */
function setState(next) {
    const wakes = next !== state && [state, next].some((either) => either === 'idle' || either === 'paused');
    state = next;
    document.body.classList.toggle('loading', state === 'loading');
    document.body.classList.toggle('paused', state === 'paused');
    document.getElementById('stateText').textContent = LABELS[state] || '';
    if (wakes) {
        wake();
    }
}

/**
 * The sign for the player's own state (PlayerState), not for the name of its event: the old station's PAUSE while the
 * next one loads is no pause, and a stream that buffers again may play on without a PLAYING. IDLE (between a LOAD and
 * its stream) leaves the sign as it is, and nothing is signed on the idle screen.
 */
function follow(playerState) {
    const next = SIGNED[playerState];
    if (next && document.body.classList.contains('playing')) {
        setState(next);
    }
}

window.playState = { follow, setState, wake };
}());
