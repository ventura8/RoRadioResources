// Copyright 2026 Sergiu Alexandrescu
// What the cast screen says about the stream, and how it spares the screen it stands on: a ring over the cover while
// the station loads or buffers, two bars while it is paused; and after five minutes with nothing pressed the page's
// content wanders a little (class "resting"), so a cover that stands for hours does not burn into a television. It never
// dims: the song stays readable. The signs and the wandering are drawn by receiver/index.html's styles. Loaded there before receiver.js.
(function playState() {
'use strict';

/** The page wanders after this long with no station started, paused or resumed and no touch. A new song does not count. */
const REST_AFTER_MS = 300000;
/** What each sign says to a screen reader; a state without a sign says nothing. */
const LABELS = { loading: 'Loading', paused: 'Paused' };
/** The page's word for each player state that has one. */
const SIGNED = { BUFFERING: 'loading', PAUSED: 'paused', PLAYING: 'playing' };

/** "idle" (no station), "loading", "playing" or "paused". */
let state = 'idle';
let restTimer = null;

/** The page in its own place, and its time to wander started again while a station is on screen. */
function wake() {
    clearTimeout(restTimer);
    document.body.classList.remove('resting');
    if (state !== 'idle') {
        restTimer = setTimeout(() => document.body.classList.add('resting'), REST_AFTER_MS);
    }
}

/** Shows the sign of `next`. A pause, a resume and the station's end wake the page; a moment of buffering does not. */
function setState(next) {
    if (next === state) {
        // The same word written again would be read out again.
        return;
    }

    const wakes = [state, next].some((either) => either === 'idle' || either === 'paused');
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

/**
 * Tells the framework of a pause its `media` element is silent about; returns what to call at each media status.
 * The framework calls a station playing (or paused, when that was asked while it loaded) once its format is known, and
 * the element starts a moment later. A pause before that finds the element paused already, so it fires no "pause": the
 * apps heard of the pause, but no PAUSE followed, so this page had no bars and the framework kept the idle screen's 5
 * minutes to end the receiver instead of a pause's 20. The element's "pause" is fired for it, once.
 */
function watchPause(media) {
    let silent = false;
    media.addEventListener('loadedmetadata', () => {
        silent = true;
    });
    const heard = () => {
        silent = false;
    };
    media.addEventListener('play', heard);
    media.addEventListener('pause', heard);

    return (playerState) => {
        if (silent && playerState === 'PAUSED') {
            media.dispatchEvent(new Event('pause'));
        }
    };
}

/** The station's page in place of the idle screen. */
function showPage() {
    document.body.classList.remove('failed');
    document.body.classList.add('playing');
}

/** The idle screen in place of the station's page, and its status line: ready, or why the last station stopped. */
function showStatus(failed) {
    setState('idle');
    document.body.classList.remove('playing');
    document.body.classList.toggle('failed', failed);
    document.getElementById('status').textContent = failed
        ? 'The station stopped: its stream could not be played. Pick it again, or another one, in RoRadio.'
        : 'Ready to play';
}

window.playState = { follow, setState, showPage, showStatus, wake, watchPause };
}());
