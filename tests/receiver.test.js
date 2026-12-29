// Copyright 2026 Sergiu Alexandrescu
// The Cast receiver's script (receiver/receiver.js): song, pictures, captions, previous / next, touch buttons, status.
// Each test loads the script afresh with the Cast framework and the page stubbed as globals, plays messages through the
// interceptors the page registered, and checks what the page declared, drew and broadcast. Loaded with require, so
// Node's coverage measures it: scripts/ci/Invoke-Tests.ps1 fails below 100 % lines, branches and functions.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const script = path.join(__dirname, '..', 'receiver', 'receiver.js');
const logoOutline = path.join(__dirname, '..', 'receiver', 'logo-outline.js');
const themeScript = path.join(__dirname, '..', 'receiver', 'theme.js');
const layoutScript = path.join(__dirname, '..', 'receiver', 'layout-report.js');
const fitScript = path.join(__dirname, '..', 'receiver', 'fit.js');
const playStateScript = path.join(__dirname, '..', 'receiver', 'play-state.js');
const pressesScript = path.join(__dirname, '..', 'receiver', 'presses.js');
const buttonsScript = path.join(__dirname, '..', 'receiver', 'song-buttons.js');
const html = fs.readFileSync(path.join(__dirname, '..', 'receiver', 'index.html'), 'utf8');
assert.ok(html.includes('<script src="receiver.js"></script>'), 'receiver/index.html loads receiver.js');
assert.ok(
    html.indexOf('<script src="logo-outline.js"></script>') < html.indexOf('<script src="receiver.js"></script>'),
    'receiver/index.html loads logo-outline.js before receiver.js',
);
assert.ok(!/<script>/.test(html), 'receiver/index.html has no inline script');
const source = [script, pressesScript, buttonsScript].map((file) => fs.readFileSync(file, 'utf8')).join('\n');

test('metadata that looks like markup is drawn as text, never parsed as HTML', () => {
    const markup = '<img src=x onerror=alert(1)>';
    const station = `${markup} FM`;
    const data = JSON.stringify({ caption: markup, station });
    const did = run([
        { type: 'LOAD', request: { media: { metadata: { title: markup, artist: markup }, customData: data } } },
    ]);
    assert.equal(did.title, markup);
    assert.equal(did.artist, markup);
    assert.equal(did.caption, markup);
    assert.equal(did.stationName, station);
    // No API that parses HTML or code anywhere in the page's script.
    for (const sink of ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write', 'eval(', 'new Function', "setTimeout('"]) {
        assert.ok(!source.includes(sink), `receiver/receiver.js uses ${sink}`);
    }
});

test('only http(s) pictures are shown, and a quote cannot break out of the backdrop url', () => {
    for (const bad of ['javascript:alert(1)', 'data:image/svg+xml,<svg onload=alert(1)>', 'not a url', 42]) {
        const did = run([loadWith([bad], JSON.stringify({ logo: bad }))]);
        assert.equal(did.cover, undefined, String(bad));
        assert.equal(did.logo, undefined, String(bad));
        assert.equal(did.backdrop, '', String(bad));
    }

    const did = run([loadWith(['https://x/a.jpg?q=")"; background:red'], '')]);
    assert.equal(did.cover, 'https://x/a.jpg?q=%22)%22;%20background:red');
    assert.equal(did.backdrop, 'url("https://x/a.jpg?q=%22)%22;%20background:red")');
});

test('the Content-Security-Policy allows the page\'s own receiver.js, no inline script and never eval', () => {
    const csp = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/);
    assert.ok(csp, 'receiver/index.html declares a Content-Security-Policy');
    const scriptSrc = csp[1].match(/script-src ([^;]*)/)[1];
    assert.match(csp[1], /^default-src 'none';/);
    assert.ok(scriptSrc.split(' ').includes("'self'"), "script-src allows 'self' (receiver.js)");
    assert.match(scriptSrc, /https:\/\/www\.gstatic\.com/);
    assert.ok(!scriptSrc.includes("'sha256-"), 'no inline-script hash: the page has no inline script');
    assert.ok(!scriptSrc.includes("'unsafe-inline'"));
    assert.ok(!csp[1].includes('unsafe-eval'));
});

// The framework's own values (cast.framework.messages.Command).
const Command = { PAUSE: 1, SEEK: 2, STREAM_VOLUME: 4, STREAM_MUTE: 8, QUEUE_NEXT: 64, QUEUE_PREV: 128, LIKE: 16384 };
// Live radio: pause and the volume, never SEEK (no scrubber or time on a touch display's media bar).
const BASE = Command.PAUSE | Command.STREAM_VOLUME | Command.STREAM_MUTE;
const { QUEUE_NEXT, QUEUE_PREV } = Command;

function element() {
    const classes = new Set();
    return {
        textContent: '',
        dataset: {},
        listeners: {},
        attributes: {},
        addEventListener(type, handler) {
            this.listeners[type] = handler;
        },
        // As a real one: the page's own focus, and a click that reaches its listener.
        focus() {
            document.activeElement = this;
        },
        click() {
            this.listeners.click();
        },
        dispatchEvent({ type }) {
            this.dispatched = [...(this.dispatched || []), type];
            this.listeners[type]();
        },
        setAttribute(name, value) {
            this.attributes[name] = value;
        },
        style: {},
        // Text fitting: a text `textHeight` line widths long at 40 px wraps to fewer lines as it shrinks; a line is
        // 1.25 times its font size.
        textHeight: 0,
        clientHeight: 0,
        get scrollHeight() {
            const size = parseFloat(this.style.fontSize || '40px');
            return Math.ceil((this.textHeight * size) / 40) * size * 1.25;
        },
        classList: {
            toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)),
            add: (name) => classes.add(name),
            remove: (name) => classes.delete(name),
            has: (name) => classes.has(name),
            contains: (name) => classes.has(name),
        },
        removeAttribute(name) {
            delete this[name];
        },
        hasAttribute(name) {
            return this[name] !== undefined;
        },
        // Drawn boxes for the test mode's rects: a box the test set, else none (not drawn).
        getBoundingClientRect() {
            return this.box || { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
        },
    };
}

/** Loads the page in a fresh context, plays `messages` and returns what the page did. */
function run(
    messages,
    {
        touch = false,
        taps = [],
        playerState = 'PLAYING',
        pictures = 'load',
        coarse,
        capabilities,
        playingMedia,
        logoPixels = [255, 255, 255, 255],
        textHeights = {},
        roundFont = 0,
        boxes = {},
        mainBox = null,
    } = {},
) {
    const elements = {};
    const stationImage = element();
    const station = element();
    station.querySelector = () => stationImage;
    elements.station = station;
    const interceptors = {};
    const did = { commands: [], broadcasts: [], statuses: [], mediaInformation: [], results: [] };
    // The device starts with QUEUE_PREV on: the page must drop it unless the station has a previous one.
    let supported = BASE | QUEUE_PREV;
    let playing = playingMedia === undefined ? { metadata: { title: 'Before' }, customData: '' } : playingMedia;
    const player = {
        getSupportedMediaCommands: () => supported,
        setSupportedMediaCommands: (commands, broadcast) => {
            supported = commands;
            did.commands.push({ commands, broadcast });
        },
        // Every status the page sends says what it shows (did.shown, the last one); a step press is also in did.broadcasts.
        broadcastStatus: (includeMedia, requestId, customData) => {
            did.statuses.push({ includeMedia, requestId, customData });
            did.shown = customData.shown;
            if (customData.step) {
                did.broadcasts.push({ includeMedia, customData });
            }
        },
        getMediaInformation: () => playing,
        setMediaInformation: (media, broadcast) => {
            playing = media;
            did.mediaInformation.push({ customData: media.customData, title: media.metadata.title, broadcast });
        },
        setMessageInterceptor: (type, handler) => {
            // As the real framework (2026-11-14): these are message types, but no interceptor may take them.
            if (type === 'QUEUE_NEXT' || type === 'QUEUE_PREV') {
                throw new Error(`Unknown message type - ${type}`);
            }

            interceptors[type] = handler;
        },
        addEventListener: (type, handler) => (did.playerEvents[type] = handler),
        getPlayerState: () => did.playerState,
        play: () => did.calls.push('play'),
        pause: () => did.calls.push('pause'),
        setMediaElement: (media) => (did.mediaElement = media),
    };
    did.playerEvents = {};
    did.playerState = playerState;
    // The page's timers (the time to dim): kept, and run when the test says so.
    did.timers = new Map();
    did.calls = [];
    const types = ['LOAD', 'QUEUE_UPDATE', 'QUEUE_NEXT', 'QUEUE_PREV', 'MEDIA_STATUS', 'USER_ACTION'];
    const context = {
        getPlayerManager: () => player,
        start: (options) => {
            did.started = true;
            did.options = options;
        },
        addEventListener: (type, handler) => (did.contextEvents = { [type]: handler }),
        getDeviceCapabilities: () => {
            if (capabilities === 'throws') {
                throw new Error('not ready');
            }

            return capabilities === 'none' ? null : { touch_input_supported: touch };
        },
    };
    // Pictures load at once ('load'), fail ('error'), or wait for the test to settle them ('later').
    did.probes = [];
    did.outlines = [];
    const side = Array.isArray(logoPixels) ? Math.round(Math.sqrt(logoPixels.length / 4)) : 1;
    function Image() {
        const probe = { naturalWidth: side, naturalHeight: side };
        Object.defineProperty(probe, 'src', {
            set(url) {
                probe.url = url;
                if (pictures === 'load') {
                    probe.onload();
                } else if (pictures === 'error') {
                    // The tone measure's probe has no error handler: a logo it cannot read stays as it is.
                    if (probe.onerror) {
                        probe.onerror();
                    }
                } else {
                    did.probes.push(probe);
                }
            },
        });
        return probe;
    }
    let timerId = 0;
    const sandbox = {
        setTimeout: (work, ms) => {
            timerId += 1;
            did.timers.set(timerId, { ms, work });
            return timerId;
        },
        clearTimeout: (id) => did.timers.delete(id),
        cast: {
            framework: {
                CastReceiverContext: { getInstance: () => context },
                CastReceiverOptions: function CastReceiverOptions() {},
                messages: {
                    Command,
                    MessageType: Object.fromEntries(types.map((type) => [type, type])),
                    PlayerState: { PLAYING: 'PLAYING', PAUSED: 'PAUSED' },
                },
                events: {
                    EventType: {
                        BUFFERING: 'BUFFERING',
                        ERROR: 'ERROR',
                        MEDIA_FINISHED: 'MEDIA_FINISHED',
                        MEDIA_STATUS: 'MEDIA_STATUS',
                        PAUSE: 'PAUSE',
                        PLAYER_LOADING: 'PLAYER_LOADING',
                        PLAYER_LOAD_COMPLETE: 'PLAYER_LOAD_COMPLETE',
                        PLAYING: 'PLAYING',
                    },
                },
                system: { DeviceCapabilities: { TOUCH_INPUT_SUPPORTED: 'touch_input_supported' }, EventType: { READY: 'ready' } },
                ui: { UiConfig: function UiConfig() {} },
            },
        },
        window: {
            devicePixelRatio: 2,
            innerWidth: 1280,
            innerHeight: 800,
            addEventListener: (type, handler) => (did.windowEvents[type] = handler),
            ...(coarse === undefined ? {} : { matchMedia: (query) => ({ matches: coarse && query === '(pointer: coarse)' }) }),
        },
        // `roundFont`: a browser's rounding, a hair above the size it was given.
        getComputedStyle: (e) => {
            const fontSize = e.style.fontSize ? `${parseFloat(e.style.fontSize) + roundFont}px` : '40px';
            return {
                color: 'rgb(255, 255, 255)',
                fontSize,
                lineHeight: `${parseFloat(fontSize) * 1.25}px`,
                opacity: e.style.opacity || '1',
                visibility: e.style.visibility || 'visible',
            };
        },
        document: {
            getElementById: (id) => (elements[id] ??= element()),
            body: element(),
            // The root's CSS variables (the theme's colours).
            documentElement: {
                style: {
                    vars: {},
                    setProperty(name, value) {
                        this.vars[name] = value;
                    },
                    removeProperty(name) {
                        delete this.vars[name];
                    },
                },
            },
            // A canvas that reads back `logoPixels` (RGBA, a square picture), or throws as a picture without CORS does;
            // what the page draws into one (the outlined logo) is kept in did.outlines.
            createElement: () => {
                const canvas = {
                    getContext: () => ({
                        drawImage: () => undefined,
                        getImageData: () => {
                            if (logoPixels === 'tainted') {
                                throw new Error('The canvas has been tainted by cross-origin data.');
                            }

                            return { data: logoPixels };
                        },
                        createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
                        putImageData: (pixels) => (canvas.drawn = pixels.data),
                    }),
                    toDataURL: () => {
                        did.outlines.push({ data: canvas.drawn, width: canvas.width, height: canvas.height });
                        return `data:image/png;base64,outline${did.outlines.length}`;
                    },
                };
                return canvas;
            },
        },
        Image,
    };
    // The page's globals for one fresh load of the script. The clock moves on a second before each message and tap
    // unless the message says otherwise (`gap`): a press repeated within a moment is the same press.
    const saved = Object.fromEntries(Object.keys(sandbox).map((name) => [name, globalThis[name]]));
    const now = Date.now;
    did.clock = 1000;
    Object.assign(globalThis, sandbox);
    Date.now = () => did.clock;
    did.windowEvents = {};
    for (const [id, height] of Object.entries(textHeights)) {
        sandbox.document.getElementById(id).textHeight = height;
    }

    for (const [id, drawn] of Object.entries(boxes)) {
        sandbox.document.getElementById(id).box = drawn;
    }

    // The page's main area, the caption band's parent: its box bounds the band.
    if (mainBox) {
        sandbox.document.getElementById('captions').parentElement = { getBoundingClientRect: () => mainBox };
    }

    try {
        // The page's scripts, in its order: the logo outline, the theme, then the receiver.
        delete require.cache[logoOutline];
        require(logoOutline);
        delete require.cache[themeScript];
        require(themeScript);
        delete require.cache[layoutScript];
        require(layoutScript);
        delete require.cache[fitScript];
        require(fitScript);
        delete require.cache[playStateScript];
        require(playStateScript);
        delete require.cache[pressesScript];
        require(pressesScript);
        delete require.cache[buttonsScript];
        require(buttonsScript);
        delete require.cache[script];
        require(script);
        play(messages, interceptors, did);
        for (const id of taps) {
            did.clock += 1000;
            elements[id].listeners.click();
        }
    } finally {
        Date.now = now;
        Object.assign(globalThis, saved);
    }

    did.document = sandbox.document;
    did.body = sandbox.document.body;
    did.root = sandbox.document.documentElement.style;
    did.interceptors = interceptors;
    did.stationImage = stationImage;
    // Later work in the same page (more messages, a framework event, a picture that settles), with its globals.
    did.within = (work) => {
        Object.assign(globalThis, sandbox);
        Date.now = () => did.clock;
        try {
            return work((more) => play(more, interceptors, did));
        } finally {
            Date.now = now;
            Object.assign(globalThis, saved);
        }
    };
    return finish(did, elements, stationImage, sandbox, () => supported);
}

/** Plays `messages` through the page's interceptors. */
function play(messages, interceptors, did) {
    for (const message of messages) {
        did.clock += message.gap ?? 1000;
        const result = interceptors[message.type](message.request ?? {});
        did.results.push(result === null ? null : 'request');
    }
}

/** What the page shows, read into `did`. */
function finish(did, elements, stationImage, sandbox, supported) {

    did.touch = sandbox.document.body.classList.has('touch');
    did.elements = elements;

    did.caption = elements.captionText ? elements.captionText.textContent : '';
    did.title = elements.title ? elements.title.textContent : '';
    did.stationName = elements.stationName ? elements.stationName.textContent : '';
    did.logo = elements.station ? stationImage.src : undefined;
    did.stationShown = elements.station ? !elements.station.classList.has('empty') : false;
    did.cover = elements.cover ? elements.cover.src : undefined;
    did.backdrop = elements.backdrop ? elements.backdrop.style.backgroundImage : undefined;
    did.artist = elements.artist ? elements.artist.textContent : '';
    did.supported = supported();
    return did;
}

/** A LOAD of a station whose item carries `customData`. */
const load = (customData, title = 'Song') => ({ type: 'LOAD', request: { media: { metadata: { title }, customData } } });

/** The app's QUEUE_UPDATE of the item playing: a song change or a caption. */
const update = (customData, title = 'Next song') => ({
    type: 'QUEUE_UPDATE',
    request: { items: [{ media: { metadata: { title }, customData } }] },
});

/** The customData the app sends: JSON text. */
const appData = (caption, previous, next) => JSON.stringify({ caption, previous, next });

test('a bare string (older app builds) is the caption alone, with no steps', () => {
    const did = run([load('Hello from an old build')]);
    assert.equal(did.caption, 'Hello from an old build');
    assert.deepEqual(did.commands, [{ commands: BASE, broadcast: true }]);
});

test('a caption that starts with a brace but is not JSON stays the caption', () => {
    const did = run([load('{not json')]);
    assert.equal(did.caption, '{not json');
    assert.equal(did.supported, BASE);
});

test('JSON after white space is read as JSON, and a caption keeps its own', () => {
    const did = run([load(` \n${appData('News', false, true)}`)]);
    assert.equal(did.caption, 'News');
    assert.equal(did.supported, BASE | QUEUE_NEXT);
    assert.equal(run([load(' {not json')]).caption, ' {not json');
});

test('JSON declares exactly the steps the station has', () => {
    const cases = [
        [false, false, BASE],
        [true, false, BASE | QUEUE_PREV],
        [false, true, BASE | QUEUE_NEXT],
        [true, true, BASE | QUEUE_PREV | QUEUE_NEXT],
    ];
    for (const [previous, next, expected] of cases) {
        const did = run([load(appData('Live words', previous, next))]);
        assert.equal(did.caption, 'Live words');
        assert.equal(did.supported, expected, `previous ${previous}, next ${next}`);
    }
});

test('only true is a step, and a missing or non-text caption is none', () => {
    const did = run([load(JSON.stringify({ previous: 'yes', next: 1, caption: 5 }))]);
    assert.equal(did.caption, '');
    assert.equal(did.supported, BASE);
});

test('a later item without steps removes the buttons the earlier one declared', () => {
    const did = run([load(appData('', true, true)), update(appData('', false, false))]);
    assert.deepEqual(
        did.commands.map((entry) => entry.commands),
        [BASE | QUEUE_PREV | QUEUE_NEXT, BASE],
    );
});

test('the page starts the receiver, or the launch is never answered and the app falls back', () => {
    assert.equal(run([]).started, true);
});

test('repeated jumps broadcast steps with rising ids, and play nothing, even on a clock set back', () => {
    const jump = (by) => ({ type: 'QUEUE_UPDATE', request: { jump: by }, gap: -100 });
    const did = run([load(appData('', true, true)), jump(1), jump(-1), jump(1)]);
    assert.deepEqual(did.results, ['request', null, null, null]);
    assert.deepEqual(
        did.broadcasts.map((entry) => entry.customData.step),
        ['next', 'previous', 'next'],
    );
    const ids = did.broadcasts.map((entry) => entry.customData.stepId);
    for (let i = 1; i < ids.length; i++) {
        assert.ok(ids[i] > ids[i - 1], `step id ${ids[i]} rises above ${ids[i - 1]} on a clock set back`);
    }
    assert.ok(did.broadcasts.every((entry) => entry.includeMedia === false));
});

test('one press is one step: a jump resent with its request id, or repeated at once, steps once (Pixel Tablet)', () => {
    // Resent 0.7 s apart: past the moment between presses, within the time a resend comes in.
    const resent = { type: 'QUEUE_UPDATE', request: { jump: 1, requestId: 7, senderId: 'tablet' }, gap: 700 };
    const did = run([load(appData('', true, true)), resent, resent, resent, resent, resent, resent, resent]);
    assert.deepEqual(
        did.broadcasts.map((entry) => entry.customData.step),
        ['next'],
    );

    const quick = { type: 'QUEUE_UPDATE', request: { jump: 1 }, gap: 100 };
    const fast = run([load(appData('', true, true)), quick, quick, quick]);
    assert.equal(fast.broadcasts.length, 1);

    // Another sender's request with the same number, a moment later, is its own press.
    const other = { type: 'QUEUE_UPDATE', request: { jump: -1, requestId: 7, senderId: 'phone' } };
    const both = run([resent, other]);
    assert.deepEqual(
        both.broadcasts.map((entry) => entry.customData.step),
        ['next', 'previous'],
    );
});

test('the tablet bar sends every press with one request id: later presses still step (one previous worked, then nothing)', () => {
    const bar = (jump, gap) => ({ type: 'QUEUE_UPDATE', request: { jump, requestId: 1, senderId: 'local' }, gap });
    const did = run([load(appData('', true, true)), bar(1), bar(-1, 7000), bar(1, 7000), bar(-1, 6000)]);
    assert.deepEqual(
        did.broadcasts.map((entry) => entry.customData.step),
        ['next', 'previous', 'next', 'previous'],
    );
    assert.equal(did.broadcasts[0].customData.via, 'local/1/next');

    // Next, then previous 2 s later and next again 0.8 s after: the bar's one request id, three presses (Greptile, #43).
    const quick = run([load(appData('', true, true)), bar(1), bar(-1, 2000), bar(1, 800)]);
    assert.deepEqual(
        quick.broadcasts.map((entry) => entry.customData.step),
        ['next', 'previous', 'next'],
    );

    // The same direction twice, 2 s apart (past a resend's time): two presses.
    const twice = run([load(appData('', true, true)), bar(1), bar(1, 2000)]);
    assert.equal(twice.broadcasts.length, 2);

    // Request id 0 (or none) tells no resend: only the moment between presses does.
    const zero = (gap) => ({ type: 'QUEUE_UPDATE', request: { jump: -1, requestId: 0, senderId: 'local' }, gap });
    const zeros = run([load(appData('', true, true)), zero(), zero(1000), zero(1000)]);
    assert.equal(zeros.broadcasts.length, 3);
    assert.equal(zeros.broadcasts[0].customData.via, '');
});

test('test mode reports a press taken for a repeat, and why; other apps never see it', () => {
    const data = JSON.stringify({ rects: true, previous: true, next: true });
    const resent = { type: 'QUEUE_UPDATE', request: { jump: 1, requestId: 9, senderId: 'tablet' }, gap: 700 };
    const did = run([load(data), resent, resent]);
    assert.deepEqual(did.statuses.at(-1).customData.skipped, 'next');
    assert.equal(did.statuses.at(-1).customData.via, 'tablet/9/next');

    // A resend after the device set its clock back is no resend: it steps.
    const setBack = run([load(appData('', true, true)), resent, { ...resent, gap: -60000 }]);
    assert.equal(setBack.broadcasts.length, 2);

    const plain = run([load(appData('', true, true)), resent, resent]);
    assert.ok(plain.statuses.every((s) => s.customData.skipped === undefined));
});

test('every status tells the senders what the screen shows: song, station, caption, pictures, steps', () => {
    const data = JSON.stringify({ caption: 'Words', previous: true, next: false, station: 'Pro FM' });
    const did = run([
        {
            type: 'LOAD',
            request: { media: { metadata: { title: 'Song', artist: 'Band', images: [{ url: 'https://x/c.jpg' }, { url: 'https://x/l.png' }] }, customData: data } },
        },
    ]);
    assert.deepEqual(did.shown, {
        title: 'Song',
        artist: 'Band',
        station: 'Pro FM',
        caption: 'Words',
        logo: true,
        cover: true,
        steps: { previous: true, next: false },
        defaultTitle: false,
        theme: null,
    });
    assert.ok(did.statuses.every((s) => s.requestId === 0 && s.includeMedia === false));
});

test('the station alone, before its song: defaultTitle, and no picture that did not load', () => {
    const named = run([load(JSON.stringify({ station: 'Pro FM' }), 'Pro FM')], { pictures: 'error' });
    assert.equal(named.shown.defaultTitle, true);
    assert.equal(named.shown.cover, false);
    assert.equal(named.shown.logo, false);
    assert.equal(run([{ type: 'LOAD', request: { media: {} } }]).shown.defaultTitle, true);
});

test('a step press carries the screen too, and an older app still reads its step and id', () => {
    const did = run([load(appData('', true, true)), { type: 'QUEUE_UPDATE', request: { jump: 1 } }]);
    const press = did.broadcasts[0].customData;
    assert.equal(press.step, 'next');
    assert.equal(typeof press.stepId, 'number');
    assert.equal(press.shown.title, 'Song');
});

test("a sender's queue jump of +1 / -1 is a step, and the song is left alone", () => {
    const did = run([
        load('caption', 'Playing'),
        { type: 'QUEUE_UPDATE', request: { jump: 1 } },
        { type: 'QUEUE_UPDATE', request: { jump: -1 } },
    ]);
    assert.deepEqual(did.results, ['request', null, null]);
    assert.deepEqual(
        did.broadcasts.map((entry) => entry.customData.step),
        ['next', 'previous'],
    );
    assert.equal(did.title, 'Playing');
    assert.deepEqual(did.mediaInformation, []);
});

test("the app's metadata update shows the song, reaches the senders and sends no step", () => {
    const data = appData('New words', false, true);
    const did = run([load('', 'Old'), update(data, 'New')]);
    assert.deepEqual(did.results, ['request', 'request']);
    assert.deepEqual(did.broadcasts, []);
    assert.equal(did.title, 'New');
    assert.equal(did.caption, 'New words');
    assert.equal(did.supported, BASE | QUEUE_NEXT);
    assert.deepEqual(did.mediaInformation, [{ customData: data, title: 'New', broadcast: true }]);
});

test('a jump other than +1 / -1 is passed on to the player', () => {
    const did = run([{ type: 'QUEUE_UPDATE', request: { jump: 2 } }]);
    assert.deepEqual(did.results, ['request']);
    assert.deepEqual(did.broadcasts, []);
});

/** A LOAD of a song with these `images` and the app's customData. */
const loadWith = (images, customData) => ({
    type: 'LOAD',
    request: { media: { metadata: { title: 'Song', images: images.map((url) => ({ url })) }, customData } },
});

test('the station name comes from the app, and nothing at all when the app sends none', () => {
    const named = run([loadWith(['https://x/cover.jpg'], JSON.stringify({ station: 'Rock FM' }))]);
    assert.equal(named.stationName, 'Rock FM');
    assert.ok(named.stationShown);

    for (const customData of ['', 'old caption', JSON.stringify({ station: 5 })]) {
        const did = run([loadWith([], customData)]);
        assert.equal(did.stationName, '');
        assert.equal(did.stationShown, false);
    }
});

test('the station logo shows beside the song cover', () => {
    const fromImages = run([loadWith(['https://x/cover.jpg', 'https://x/logo.png'], '')]);
    assert.equal(fromImages.logo, 'https://x/logo.png');

    const fromData = run([loadWith(['https://x/cover.jpg'], JSON.stringify({ logo: 'https://x/logo.png' }))]);
    assert.equal(fromData.logo, 'https://x/logo.png');
    assert.ok(fromData.stationShown);
});

test('a touch display gets this page, not the default audio UI: own media element and touchScreenOptimizedApp', () => {
    const did = run([]);
    assert.equal(did.options.uiConfig.touchScreenOptimizedApp, true);
    assert.equal(did.mediaElement, did.elements.media);
    assert.equal(did.options.maxInactivity, 3600);
});

test('test mode ({"rects": true}): the drawn boxes, their colours, the pixel ratio and the viewport, for the device E2E', () => {
    const data = JSON.stringify({ rects: true, station: 'Pro FM' });
    const did = run([{ type: 'LOAD', request: { media: { metadata: { title: 'Song' }, customData: data } } }]);
    assert.deepEqual(did.shown.rects, {});
    assert.equal(did.shown.scale, 2);
    assert.deepEqual(did.shown.viewport, [1280, 800]);

    did.elements.title.box = { left: 10, top: 20, right: 110, bottom: 60, width: 100, height: 40 };
    did.stationImage.box = { left: 0, top: 70, right: 50, bottom: 120, width: 50, height: 50 };
    did.within((more) => more([{ type: 'LOAD', request: { media: { metadata: { title: 'Song' }, customData: data } } }]));
    assert.deepEqual(did.shown.rects, {
        title: { box: [10, 20, 110, 60], color: 'rgb(255, 255, 255)', text: 'Song' },
        station: { box: [0, 70, 50, 120], color: 'rgb(255, 255, 255)', text: '' },
    });

    // A text hidden by visibility or a zero opacity keeps its box but is not drawn: it is left out (CodeRabbit, #49).
    did.elements.artist.box = { left: 10, top: 60, right: 110, bottom: 90, width: 100, height: 30 };
    did.elements.artist.style.visibility = 'hidden';
    did.elements.cover.box = { left: 0, top: 0, right: 5, bottom: 5, width: 5, height: 5 };
    did.elements.cover.style.opacity = '0';
    did.within((more) => more([{ type: 'LOAD', request: { media: { metadata: { title: 'Song' }, customData: data } } }]));
    assert.deepEqual(Object.keys(did.shown.rects).sort(), ['station', 'title']);
    did.elements.cover.style.opacity = '1';
    did.within((more) => more([{ type: 'LOAD', request: { media: { metadata: { title: 'Song' }, customData: data } } }]));
    assert.equal(did.shown.rects.cover.text, '');

    // So does a text inside a see-through part of the page (CodeRabbit's second look, #49).
    did.elements.title.parentElement = { style: { opacity: '0' } };
    did.within((more) => more([{ type: 'LOAD', request: { media: { metadata: { title: 'Song' }, customData: data } } }]));
    assert.deepEqual(Object.keys(did.shown.rects).sort(), ['cover', 'station']);

    // Without the flag (every app): no rects.
    assert.equal(run([load('')]).shown.rects, undefined);
});

/** RGBA pixels: `dark` dark opaque ones, `light` white opaque ones and `clear` see-through ones. */
const pixels = (dark, light, clear) => [
    ...Array(dark).fill([0, 20, 40, 255]).flat(),
    ...Array(light).fill([255, 255, 255, 255]).flat(),
    ...Array(clear).fill([0, 0, 0, 0]).flat(),
];

/** A square RGBA logo `size` px wide: a `mark`-coloured square of `inner` px in its middle, see-through around it. */
function squareLogo(size, inner, mark) {
    const from = (size - inner) / 2;
    const data = [];
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const inside = x >= from && x < from + inner && y >= from && y < from + inner;
            data.push(...(inside ? mark : [0, 0, 0, 0]));
        }
    }

    return data;
}

/** The [r, g, b, a] pixel (x, y) of an outline the page drew. */
const at = (drawn, x, y) => Array.from(drawn.data.slice((y * drawn.width + x) * 4, (y * drawn.width + x) * 4 + 4));

/** receiver/logo-outline.js on its own, for its measure. */
function outlineModule() {
    const saved = globalThis.window;
    globalThis.window = {};
    try {
        delete require.cache[logoOutline];
        require(logoOutline);
        return globalThis.window.logoOutline;
    } finally {
        globalThis.window = saved;
    }
}

test('a dark logo on transparency gets the light plate\'s outline, a light one the dark plate\'s (the app\'s LogoOutline)', () => {
    const images = ['https://x/cover.jpg', 'https://x/logo.png'];
    const dark = run([loadWith(images, '')], { logoPixels: pixels(8, 2, 6) });
    assert.equal(dark.stationImage.classList.has('outlined'), true);
    assert.equal(dark.logo, 'data:image/png;base64,outline1');
    const light = run([loadWith(images, '')], { logoPixels: pixels(2, 8, 6) });
    assert.equal(light.stationImage.classList.has('outlined'), true);
    // Nothing opaque, a picture the canvas may not read (no CORS), or an empty one: as it is, no outline.
    for (const logoPixels of [pixels(0, 0, 16), 'tainted', []]) {
        const plain = run([loadWith(images, '')], { logoPixels });
        assert.equal(plain.stationImage.classList.has('outlined'), false, String(logoPixels));
        assert.equal(plain.logo, 'https://x/logo.png');
    }
});

test('the outline\'s band is 3 DIP of the 62 DIP logo, its outer 2 DIP the keyline; the logo inside is unchanged', () => {
    // A 56 px mark: the band is 3 * 56 / 56 = 3 px, so the picture grows by 4 px on each side.
    const mark = [10, 20, 40, 255];
    const did = run([loadWith(['https://x/c.jpg', 'https://x/l.png'], '')], { logoPixels: squareLogo(64, 56, mark) });
    const [drawn] = did.outlines;
    assert.equal(drawn.width, 56 + 8);
    const middle = 32;
    // Inside: the logo's own pixels.
    assert.deepEqual(at(drawn, 4, middle), mark);
    assert.deepEqual(at(drawn, middle, middle), mark);
    // Pixel centres 1, 2 and 3 px out (the band's inner 1 px is the plate, its outer 2 px the keyline, as
    // LogoOutline.Compose): half the light plate (#E6E6E6) and half its keyline (#B8B8B8), opaque; the keyline,
    // opaque; the keyline at its anti-aliased outer edge, half covered.
    assert.deepEqual(at(drawn, 3, middle), [0xCF, 0xCF, 0xCF, 255]);
    assert.deepEqual(at(drawn, 2, middle), [0xB8, 0xB8, 0xB8, 255]);
    assert.deepEqual(at(drawn, 1, middle), [0xB8, 0xB8, 0xB8, 128]);
    // Beyond the band: nothing.
    assert.equal(at(drawn, 0, 0)[3], 0);
    // A white mark: the dark plate (#262626) and its keyline (#4A4A4A).
    const white = run([loadWith(['https://x/c.jpg', 'https://x/w.png'], '')], { logoPixels: squareLogo(64, 56, [255, 255, 255, 255]) });
    assert.deepEqual(at(white.outlines[0], 3, middle), [0x38, 0x38, 0x38, 255]);
    assert.deepEqual(at(white.outlines[0], 2, middle), [0x4A, 0x4A, 0x4A, 255]);
});

test('a logo that fills its own opaque rectangle, or reads on either plate, gets no outline', () => {
    const images = ['https://x/c.jpg', 'https://x/l.png'];
    // Opaque to every edge, one see-through pixel inside: its own rectangle.
    const filled = [...pixels(5, 0, 0), ...pixels(0, 0, 1), ...pixels(10, 0, 0)];
    assert.equal(run([loadWith(images, '')], { logoPixels: filled }).stationImage.classList.has('outlined'), false);
    const grey = [128, 128, 128, 255];
    assert.equal(run([loadWith(images, '')], { logoPixels: squareLogo(8, 4, grey) }).stationImage.classList.has('outlined'), false);
});

test('the plate is chosen as LogoTone chooses it: 3:1 first, a tie at 3:1 decided at 2:1, else the theme\'s', () => {
    const { tone } = outlineModule();
    const clear = [0, 0, 0, 0];
    // #606060 shows at 3:1 on the light plate only and at 2:1 on both; #A8A8A8 at 3:1 on the dark plate only.
    assert.equal(tone([0x60, 0x60, 0x60, 255, 0xA8, 0xA8, 0xA8, 255, ...clear]), 'dark');
    assert.equal(tone([128, 128, 128, 255, ...clear]), '');
    assert.equal(tone([0, 0, 0, 255, ...clear]), 'light');
    assert.equal(tone([255, 255, 255, 255, ...clear]), 'dark');
    assert.equal(tone([0, 0, 0, 255]), '');
    assert.equal(tone([]), '');
});

test('the logo in the cover\'s place is outlined too; a song\'s cover never is', () => {
    const asCover = run([loadWith(['https://x/logo.png'], '')], { logoPixels: pixels(8, 2, 6) });
    assert.equal(asCover.elements.cover.classList.has('outlined'), true);
    const song = run([loadWith(['https://x/cover.jpg', 'https://x/logo.png'], '')], { logoPixels: pixels(8, 2, 6) });
    assert.equal(song.elements.cover.classList.has('outlined'), false);
    assert.equal(song.cover, 'https://x/cover.jpg');
});

test('an outline drawn before the plain picture loads stays', () => {
    const did = run([loadWith(['https://x/c.jpg', 'https://x/l.png'], '')], { pictures: 'later', logoPixels: pixels(8, 2, 6) });
    const probes = did.probes.filter((p) => p.url === 'https://x/l.png');
    for (const probe of [...probes.filter((p) => p.crossOrigin), ...probes.filter((p) => !p.crossOrigin)]) {
        did.within(() => probe.onload());
    }

    assert.equal(did.stationImage.src, 'data:image/png;base64,outline1');
});

test('a slow outline of an old logo never marks the new one', () => {
    const did = run([loadWith(['https://x/c.jpg', 'https://x/old.png'], '')], { pictures: 'later', logoPixels: pixels(8, 2, 6) });
    did.within((more) => more([loadWith(['https://x/c.jpg', 'https://x/new.png'], '')]));
    for (const probe of did.probes.filter((p) => p.url === 'https://x/old.png')) {
        did.within(() => probe.onload());
    }

    assert.equal(did.stationImage.classList.has('outlined'), false);
});

test('the song\'s texts are never cut: they keep their size while they fit, then the caption yields, the year joins, and they shrink', () => {
    // At 800 px high: 24 px at 1080p is 17.8 px, the floor (16 px at 1080p) 11.9 px.
    const floor = (16 * 800 / 1080).toFixed(2);
    const metadata = { title: 'Song', albumName: 'Album', releaseDate: '2015' };
    const data = JSON.stringify({ caption: 'Live words' });
    const roomy = run([{ type: 'LOAD', request: { media: { metadata, customData: data } } }]);
    for (const id of ['title', 'artist', 'release', 'yearLine']) {
        assert.equal(roomy.elements[id].style.fontSize, '', `${id} at its own size`);
    }
    assert.equal(roomy.body.classList.has('caption-yields'), false);
    assert.equal(roomy.body.classList.has('captioned'), true);
    assert.equal(roomy.elements.yearLine.textContent, '2015');

    // The song's column overflows whatever is done (a constant over its height): the caption yields, the year joins
    // the album's line, and every text shrinks to the floor, never further.
    const full = run([{ type: 'LOAD', request: { media: { metadata, customData: data } } }], { textHeights: { song: 1 } });
    assert.equal(full.body.classList.has('caption-yields'), true);
    assert.equal(full.body.classList.has('captioned'), false);
    assert.equal(full.elements.year.textContent, '2015');
    // The station's name shrinks with them: a long one is never cut at the column's bottom (CodeRabbit, #48).
    for (const id of ['title', 'artist', 'release', 'yearLine', 'stationName']) {
        assert.equal(parseFloat(full.elements[id].style.fontSize).toFixed(2), floor, id);
    }

    // With no caption to yield, the next steps come at once.
    const noCaption = run([{ type: 'LOAD', request: { media: { metadata } } }], { textHeights: { song: 1 } });
    assert.equal(noCaption.body.classList.has('caption-yields'), false);
    assert.equal(parseFloat(noCaption.elements.title.style.fontSize).toFixed(2), floor);

    // The album line reaching into the station's line under it (tablet, a long song): it shrinks too. With no
    // station's line (none sent), only the column's own height counts.
    const box = (top, bottom) => ({ left: 0, right: 10, width: 10, top, bottom, height: bottom - top });
    const into = run([load(JSON.stringify({ station: 'Pro FM' }), 'Song')], { boxes: { release: box(300, 420), station: box(400, 500) } });
    assert.equal(parseFloat(into.elements.release.style.fontSize).toFixed(2), floor);
    const noStation = run([load('', 'Song')], { boxes: { release: box(300, 420), station: box(400, 500) } });
    assert.equal(noStation.elements.release.style.fontSize, '');

    // A size the browser rounded a little above the floor is the floor: no endless shrinking to the same size.
    const rounded = run([load('', 'Song')], { textHeights: { song: 1 }, roundFont: 0.0001 });
    assert.ok(parseFloat(rounded.elements.release.style.fontSize) < 16 * 800 / 1080 + 0.5);

    // The screen changes size: fitted again from the full size.
    full.elements.song.textHeight = 0;
    full.within(() => full.windowEvents.resize());
    assert.equal(full.elements.title.style.fontSize, '');
    assert.equal(full.body.classList.has('caption-yields'), false);
});

test('a caption band past the bottom of the safe area yields to the song (the caption is the first to give way)', () => {
    const box = (top, bottom) => ({ left: 0, right: 10, width: 10, top, bottom, height: bottom - top });
    const did = run([{ type: 'LOAD', request: { media: { metadata: { title: 'Song' }, customData: JSON.stringify({ caption: 'Words' }) } } }], {
        boxes: { captions: box(700, 900) },
        mainBox: box(0, 800),
    });
    assert.equal(did.body.classList.has('caption-yields'), true);
});

test('no song (the station alone): its name once, never repeated as the title or the artist', () => {
    const did = run([
        { type: 'LOAD', request: { media: { metadata: { title: 'Pro FM', artist: ' pro fm ', albumName: 'Pro FM' }, customData: JSON.stringify({ station: 'Pro FM' }) } } },
    ]);
    assert.equal(did.stationName, 'Pro FM');
    assert.equal(did.title, '');
    assert.equal(did.artist, '');
    assert.equal(did.elements.album.textContent, '');
    assert.equal(did.elements.release.classList.has('empty'), true);
    const texts = [did.stationName, did.title, did.artist, did.elements.album.textContent].filter(Boolean);
    assert.equal(new Set(texts).size, texts.length, 'no text twice on screen');
});

test("a song's own fields may repeat each other: a title, album and artist that are one string all show", () => {
    const did = run([
        { type: 'LOAD', request: { media: { metadata: { title: 'Abba', artist: 'Abba', albumName: 'Abba' }, customData: JSON.stringify({ station: 'Pro FM' }) } } },
    ]);
    assert.deepEqual([did.title, did.artist, did.elements.album.textContent], ['Abba', 'Abba', 'Abba']);
});

test('a touch display is marked, so the page keeps clear of its system media bar', () => {
    assert.equal(run([], { touch: true }).touch, true);
    assert.equal(run([]).touch, false);
});

test('no playback buttons of its own: the system media bar has previous / pause / next, and a step the station lacks is not declared', () => {
    const did = run([load(JSON.stringify({ previous: false, next: true }))], { touch: true });
    assert.deepEqual(did.shown.steps, { next: true, previous: false });
    assert.equal(did.supported, BASE | QUEUE_NEXT);
    assert.equal(did.elements.previous, undefined);
    assert.equal(did.elements.next, undefined);
    assert.equal(did.elements.playPause, undefined);
    assert.deepEqual([...html.matchAll(/<button id="(\w+)"/g)].map(([, id]) => id), ['favorite', 'bookmark']);
    const [buttonsAt, receiverAt] = ['song-buttons.js', 'receiver.js'].map((file) => html.indexOf(`<script src="${file}"></script>`));
    assert.ok(buttonsAt >= 0 && receiverAt > buttonsAt, `the buttons' script at ${buttonsAt}, the receiver's at ${receiverAt}`);
});

/** The page's two buttons as they are: hidden, or on / off. */
const buttons = (did) => ['favorite', 'bookmark'].map((id) => (did.elements[id].hidden ? 'none' : did.elements[id].attributes['aria-pressed']));
/** A LOAD with the app's favorite and bookmark. */
const marked = (marks, more = {}) => load(JSON.stringify({ station: 'Pro FM', ...marks, ...more }));

test('the favorite and the bookmark show as the app sends them, and not at all without a yes or a no', () => {
    const cases = [
        [{}, ['none', 'none'], {}],
        [{ favorite: false }, ['false', 'none'], { favorite: false }],
        [{ favorite: true, saved: false }, ['true', 'false'], { favorite: true, saved: false }],
        [{ favorite: false, saved: true }, ['false', 'true'], { favorite: false, saved: true }],
        [{ favorite: 'true', saved: 1 }, ['none', 'none'], {}],
        [{ favorite: null, saved: null }, ['none', 'none'], {}],
    ];
    for (const [marks, drawn, shown] of cases) {
        const did = run([marked(marks)]);
        assert.deepEqual(buttons(did), drawn, JSON.stringify(marks));
        const { favorite, saved } = did.shown;
        assert.deepEqual(JSON.parse(JSON.stringify({ favorite, saved })), shown);
    }

    assert.deepEqual(buttons(run([load('An older app: a caption')])), ['none', 'none']);
});

test('a press asks the app for the other state, once, and the sign waits for the app', () => {
    const did = run([marked({ favorite: false, saved: true })]);
    const tap = (id, gap) => did.within(() => {
        did.clock += gap;
        did.elements[id].listeners.click();
    });
    tap('favorite', 1000);
    // The other button right after it is a press of its own; the same one again within a moment is not.
    tap('bookmark', 100);
    tap('favorite', 100);
    const sent = () => did.broadcasts.map(({ customData }) => [customData.step, customData.on]);
    assert.deepEqual(sent(), [['favorite', true], ['bookmark', false]]);
    assert.deepEqual(buttons(did), ['false', 'true'], 'nothing changes without the app');
    const ids = did.broadcasts.map(({ customData }) => customData.stepId);
    assert.ok(ids[1] > ids[0]);

    // No answer: pressed again later, it asks for the same.
    tap('favorite', 1000);
    assert.deepEqual(sent().at(-1), ['favorite', true]);

    did.within((more) => more([update(JSON.stringify({ station: 'Pro FM', favorite: true, saved: false }))]));
    assert.deepEqual(buttons(did), ['true', 'false']);
    tap('favorite', 1000);
    assert.deepEqual(sent().at(-1), ['favorite', false]);
});

test('a press right after another is a repeat only when it asks for the same: an undo, a new song and a new station are not', () => {
    const now = (title, station, favorite, saved) => ({ type: 'LOAD', request: { media: { metadata: { title, artist: 'A band' }, customData: JSON.stringify({ station, favorite, saved }) } } });
    const did = run([now('One', 'Pro FM', false, false)]);
    const sent = () => did.broadcasts.map(({ customData }) => [customData.step, customData.on]);
    const tap = (id) => did.within(() => {
        did.clock += 50;
        did.elements[id].listeners.click();
    });
    /** The app's data drawn 10 ms later, then a press 50 ms after it. */
    const then = (data, id) => {
        did.within((more) => more([{ ...data, gap: 10 }]));
        tap(id);
    };
    tap('favorite');
    tap('favorite');
    assert.deepEqual(sent(), [['favorite', true]], 'one press that came twice');
    then(now('One', 'Pro FM', true, false), 'favorite');
    assert.deepEqual(sent().slice(1), [['favorite', false]], 'the undo');
    tap('favorite');
    assert.equal(sent().length, 2, 'the undo that came twice');
    then(now('One', 'Kiss FM', true, false), 'favorite');
    assert.deepEqual(sent().slice(2), [['favorite', false]], 'another station');
    then(now('Two', 'Kiss FM', true, false), 'favorite');
    assert.equal(sent().length, 3, 'a new song is the same station');

    tap('bookmark');
    tap('bookmark');
    assert.deepEqual(sent().slice(3), [['bookmark', true]]);
    then(now('Three', 'Kiss FM', true, false), 'bookmark');
    assert.deepEqual(sent().slice(4), [['bookmark', true]], 'the next song');
});

/** Presses `key` on the page; whether its default was prevented. */
function keyDown(did, key, repeat = false) {
    let prevented = false;
    did.within(() => {
        did.clock += 1000;
        did.windowEvents.keydown({ key, preventDefault: () => (prevented = true), repeat });
    });
    return prevented;
}

test('left and right move between the two buttons, Enter presses the one with the focus', () => {
    const did = run([marked({ favorite: false, saved: false })]);
    const focused = () => ['favorite', 'bookmark'].find((id) => did.document.activeElement === did.elements[id]);
    assert.equal(keyDown(did, 'Enter'), false, 'no button has the focus yet');
    assert.equal(did.broadcasts.length, 0);
    const way = ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowLeft'].map((key) => {
        assert.equal(keyDown(did, key), false);
        return focused();
    });
    assert.deepEqual(way, ['favorite', 'bookmark', 'bookmark', 'favorite', 'favorite']);
    keyDown(did, 'ArrowDown');
    assert.equal(focused(), 'favorite');

    assert.equal(keyDown(did, 'Enter'), true, 'the browser does not click it a second time');
    assert.equal(keyDown(did, 'Enter', true), true);
    assert.deepEqual(did.broadcasts.map(({ customData }) => customData.step), ['favorite'], 'a held key is one press');
    // Not the test mode: no key is told to anyone.
    assert.ok(did.statuses.every(({ customData }) => !('key' in customData)));
});

test('the keys are left alone with no button to go to: none sent, or the idle screen', () => {
    const none = run([marked({})]);
    keyDown(none, 'ArrowRight');
    assert.equal(none.document.activeElement, undefined);

    const idle = run([marked({ favorite: true })]);
    idle.within(() => idle.playerEvents.MEDIA_FINISHED({}));
    keyDown(idle, 'ArrowRight');
    assert.equal(idle.document.activeElement, undefined);

    const one = run([marked({ favorite: true })]);
    keyDown(one, 'ArrowLeft');
    keyDown(one, 'ArrowRight');
    assert.equal(one.document.activeElement, one.elements.favorite);
});

test('the test mode alone reports keys and user actions, and declares LIKE', () => {
    const did = run([marked({ favorite: false })]);
    assert.equal(did.supported & Command.LIKE, 0);
    assert.equal(did.interceptors.USER_ACTION, undefined);

    did.within((more) => more([marked({ favorite: false }, { rects: true }), marked({ favorite: false }, { rects: true })]));
    assert.equal(did.commands.at(-1).commands, BASE | Command.LIKE);
    keyDown(did, 'MediaPlayPause');
    assert.equal(did.statuses.at(-1).customData.key, 'MediaPlayPause');
    const request = { userAction: 'LIKE' };
    assert.equal(did.within(() => did.interceptors.USER_ACTION(request)), request);
    assert.equal(did.statuses.at(-1).customData.userAction, 'LIKE');

    did.within((more) => more([marked({ favorite: false })]));
    assert.equal(did.commands.at(-1).commands, BASE);
    assert.equal(did.interceptors.USER_ACTION, null);
});

test('a logo that is already the cover (no song cover) is not shown twice', () => {
    const did = run([loadWith(['https://x/logo.png'], JSON.stringify({ logo: 'https://x/logo.png' }))]);
    assert.equal(did.logo, undefined);
    assert.equal(did.stationShown, false);
});

test('a song with no app data and no metadata fields shows empty text, not "undefined"', () => {
    const did = run([{ type: 'LOAD', request: { media: {} } }, { type: 'LOAD', request: {} }]);
    assert.equal(did.title, '');
    assert.equal(did.caption, '');
    assert.equal(did.elements.artist.textContent, '');
    assert.equal(did.elements.release.classList.has('empty'), true);
    assert.equal(did.body.classList.has('playing'), true);
});

test('the song name, subtitle, album and year are used when the main fields are missing', () => {
    const metadata = { songName: 'Name', subtitle: 'Sub', albumName: 'Album', releaseDate: '2015-03-01' };
    const did = run([{ type: 'LOAD', request: { media: { metadata } } }]);
    assert.equal(did.title, 'Name');
    assert.equal(did.elements.artist.textContent, 'Sub');
    assert.equal(did.elements.album.textContent, 'Album');
    // The year on its own line under the album while there is room (owner, 2026-11-14).
    assert.equal(did.elements.year.textContent, '');
    assert.equal(did.elements.yearLine.textContent, '2015');
    assert.equal(did.elements.yearLine.classList.has('empty'), false);
    assert.equal(did.elements.release.classList.has('empty'), false);
});

test('the year joins the album\'s line only when the column has no room for its own; with no album it is that line', () => {
    const metadata = { title: 'Song', albumName: 'Album', releaseDate: '2015' };
    // The song's column too full (its own height over it): the year joins the album's line.
    const tight = run([{ type: 'LOAD', request: { media: { metadata } } }], { textHeights: { song: 1 } });
    assert.equal(tight.elements.year.textContent, '2015');
    assert.equal(tight.elements.yearLine.textContent, '');
    assert.equal(tight.elements.yearLine.classList.has('empty'), true);

    const noAlbum = run([{ type: 'LOAD', request: { media: { metadata: { title: 'Song', releaseDate: '2015' } } } }]);
    assert.equal(noAlbum.elements.year.textContent, '2015');
    assert.equal(noAlbum.elements.yearLine.textContent, '');
    assert.equal(noAlbum.elements.release.classList.has('empty'), false);
});

test('a cover that loads is the backdrop; one that fails leaves no picture and no backdrop', () => {
    const shown = run([loadWith(['https://x/cover.jpg'], '')]);
    assert.equal(shown.elements.cover.src, 'https://x/cover.jpg');
    assert.equal(shown.elements.backdrop.style.backgroundImage, 'url("https://x/cover.jpg")');
    assert.equal(shown.elements.cover.classList.has('logo'), true);

    // A cover that fails, with no logo: no picture and no backdrop.
    const failed = run([loadWith(['https://x/cover.jpg'], '')], { pictures: 'error' });
    assert.equal(failed.elements.cover.src, undefined);
    assert.equal(failed.elements.backdrop.style.backgroundImage, '');
    assert.equal(failed.elements.backdrop.classList.has('shown'), false);

    // A cover that fails, with the station's logo: the logo is the backdrop (CodeRabbit, #46).
    const toLogo = run([loadWith(['https://x/cover.jpg', 'https://x/logo.png'], '')], { pictures: 'error' });
    assert.equal(toLogo.elements.cover.src, undefined);
    assert.equal(toLogo.elements.backdrop.style.backgroundImage, 'url("https://x/logo.png")');

    // No picture in the cover's place: the station's logo is the backdrop.
    const logoOnly = run([loadWith([], JSON.stringify({ logo: 'https://x/logo.png' }))]);
    assert.equal(logoOnly.elements.backdrop.style.backgroundImage, 'url("https://x/logo.png")');
});

test('every outgoing media status, a GET_STATUS answer too, says what the screen shows; a step press keeps its data', () => {
    const did = run([load(JSON.stringify({ station: 'Pro FM' }), 'Song')]);
    const status = did.within(() => did.interceptors.MEDIA_STATUS({ playerState: 'PLAYING' }));
    assert.equal(status.customData.shown.title, 'Song');
    const press = { step: 'next', stepId: 5 };
    assert.equal(did.within(() => did.interceptors.MEDIA_STATUS({ customData: press })).customData, press);
});

test('live radio: a status with media is LIVE with no duration and no seekable range', () => {
    const did = run([load('')]);
    const status = did.within(() =>
        did.interceptors.MEDIA_STATUS({ liveSeekableRange: { start: 0, end: 9 }, media: { streamType: 'BUFFERED', duration: 9 } }),
    );
    assert.equal('liveSeekableRange' in status, false);
    assert.equal(status.media.streamType, 'LIVE');
    assert.equal('duration' in status.media, false);
});

test("the app's cover colour theme: its colours on the page and in the status; off, the default look", () => {
    const themed = JSON.stringify({ theme: { accent: '#F0E040', tint: '#5A5418' } });
    const did = run([load(themed)]);
    assert.equal(did.body.classList.has('themed'), true);
    assert.deepEqual(did.root.vars, { '--theme-tint': '#5a5418', '--accent': '#f0e040' });
    assert.deepEqual(did.shown.theme, { accent: '#f0e040', tint: '#5a5418' });

    // Switched off in the app: the next song comes without a theme, and the page is back to its own look.
    did.within((more) => more([update('', 'Next')]));
    assert.equal(did.body.classList.has('themed'), false);
    assert.deepEqual(did.root.vars, {});
    assert.equal(did.shown.theme, null);

    // Anything but two #rrggbb colours is no theme (never CSS from a sender).
    for (const bad of [{ accent: 'red', tint: '#000000' }, { accent: '#000000' }, { accent: ['#f0e040'], tint: '#000000' }, 'dark', null, 5]) {
        const plain = run([load(JSON.stringify({ theme: bad, station: 'Pro FM', next: true }), 'Song')]);
        assert.equal(plain.body.classList.has('themed'), false, JSON.stringify(bad));
        // A bad theme costs nothing else of the item: its station and steps stay (#46).
        assert.equal(plain.stationName, 'Pro FM', JSON.stringify(bad));
        assert.equal(plain.supported, BASE | QUEUE_NEXT, JSON.stringify(bad));
    }
});

test('a slow old picture never replaces a newer one, loaded or failed', () => {
    const did = run([loadWith(['https://x/old.jpg'], '')], { pictures: 'later' });
    did.within((more) => more([loadWith(['https://x/new.jpg'], '')]));
    const [oldCover, newCover] = did.probes.filter((probe) => probe.crossOrigin === undefined);
    did.within(() => newCover.onload());
    did.within(() => oldCover.onload());
    did.within(() => oldCover.onerror());
    assert.equal(did.elements.cover.src, 'https://x/new.jpg');
    assert.equal(did.elements.backdrop.style.backgroundImage, 'url("https://x/new.jpg")');
});

test('a station that ends goes back to the idle screen; a failed stream says why', () => {
    const did = run([load('')]);
    did.within(() => did.playerEvents.MEDIA_FINISHED({ endedReason: 'END_OF_STREAM' }));
    assert.equal(did.body.classList.has('playing'), false);
    assert.equal(did.body.classList.has('failed'), false);
    assert.equal(did.elements.status.textContent, 'Ready to play');

    did.within(() => did.playerEvents.MEDIA_FINISHED({ endedReason: 'ERROR' }));
    assert.equal(did.body.classList.has('failed'), true);
    assert.match(did.elements.status.textContent, /could not be played/);

    did.within(() => did.playerEvents.MEDIA_FINISHED());
    assert.equal(did.body.classList.has('failed'), false);

    did.within(() => did.playerEvents.ERROR({}));
    assert.equal(did.body.classList.has('failed'), true);
    did.within((more) => more([load('')]));
    assert.equal(did.body.classList.has('failed'), false);
    assert.equal(did.body.classList.has('playing'), true);
});

/** The player in `state`, then its event `type`, as the framework fires it. */
const playerEvent = (did, type, state) => {
    did.playerState = state;
    did.within(() => did.playerEvents[type]({ type }));
};
/** The sign on screen: its class and the word a screen reader says. */
const sign = (did) => [['loading', 'paused'].filter((name) => did.body.classList.has(name)).join(' '), did.elements.stateText.textContent];

test('a station shows the loading sign until it plays, and again while it buffers; a pause shows the paused sign', () => {
    const did = run([load('')]);
    assert.deepEqual(sign(did), ['loading', 'Loading']);
    // The last station's PAUSE while this one loads: the player is idle, and that is no pause.
    playerEvent(did, 'PAUSE', 'IDLE');
    assert.deepEqual(sign(did), ['loading', 'Loading']);
    playerEvent(did, 'PLAYING', 'PLAYING');
    assert.deepEqual(sign(did), ['', '']);
    playerEvent(did, 'BUFFERING', 'BUFFERING');
    assert.deepEqual(sign(did), ['loading', 'Loading']);
    // The end of buffering without a PLAYING of its own.
    playerEvent(did, 'BUFFERING', 'PLAYING');
    assert.deepEqual(sign(did), ['', '']);
    playerEvent(did, 'PAUSE', 'PAUSED');
    assert.deepEqual(sign(did), ['paused', 'Paused']);
    // A song update while paused keeps the sign.
    did.within((more) => more([update('')]));
    assert.deepEqual(sign(did), ['paused', 'Paused']);
    // A station loaded without playing is paused.
    did.within((more) => more([load('')]));
    playerEvent(did, 'PLAYER_LOAD_COMPLETE', 'PAUSED');
    assert.deepEqual(sign(did), ['paused', 'Paused']);
});

test('a pause before the first sound: the media element, which had not started, fires its "pause" for the framework, once', () => {
    const did = run([load('')]);
    const { media } = did.elements;
    const fired = () => media.dispatched || [];
    const heard = (type) => did.within(() => media.listeners[type]());
    playerEvent(did, 'MEDIA_STATUS', 'PAUSED');
    assert.deepEqual(fired(), [], 'the station before it, while this one has no stream yet');
    heard('loadedmetadata');
    playerEvent(did, 'MEDIA_STATUS', 'PLAYING');
    assert.deepEqual(fired(), []);
    playerEvent(did, 'MEDIA_STATUS', 'PAUSED');
    playerEvent(did, 'MEDIA_STATUS', 'PAUSED');
    assert.deepEqual(fired(), ['pause'], 'once, whatever statuses follow');
    // Started, the element tells of its pauses itself.
    heard('loadedmetadata');
    heard('play');
    playerEvent(did, 'MEDIA_STATUS', 'PAUSED');
    assert.deepEqual(fired(), ['pause']);
});

test('the idle screen has no sign, and a late event of the player brings none', () => {
    const did = run([load('')]);
    did.within(() => did.playerEvents.MEDIA_FINISHED({}));
    assert.deepEqual(sign(did), ['', '']);
    playerEvent(did, 'PAUSE', 'PAUSED');
    assert.deepEqual(sign(did), ['', '']);
});

test('the end of a station that another one replaced leaves the new one on screen, its ring and its time to dim', () => {
    const did = run([load('')]);
    playerEvent(did, 'PLAYING', 'PLAYING');
    // The framework's order on a switch: the new LOAD, then the old station's end, then the new one's own events.
    did.within((more) => more([load('')]));
    did.within(() => did.playerEvents.MEDIA_FINISHED({ endedReason: 'INTERRUPTED' }));
    assert.equal(did.body.classList.has('playing'), true);
    assert.deepEqual(sign(did), ['loading', 'Loading']);
    assert.equal(did.timers.size, 1);
    playerEvent(did, 'PLAYING', 'PLAYING');
    assert.deepEqual(sign(did), ['', '']);
    assert.equal(did.timers.size, 1);
});

test('a station replaced before it sounded ends as an error: the new one, loading, is on screen all the same', () => {
    const did = run([load('')]);
    did.within((more) => more([load('')]));
    did.within(() => did.playerEvents.MEDIA_FINISHED({ endedReason: 'ERROR' }));
    playerEvent(did, 'PLAYER_LOADING', 'BUFFERING');
    assert.equal(did.body.classList.has('playing'), true);
    assert.equal(did.body.classList.has('failed'), false);
    assert.deepEqual(sign(did), ['loading', 'Loading']);
    assert.equal(did.timers.size, 1);
    // The new station's own failure still says so.
    did.within(() => did.playerEvents.MEDIA_FINISHED({ endedReason: 'ERROR' }));
    assert.equal(did.body.classList.has('failed'), true);
    assert.equal(did.timers.size, 0);
});

test('a song update that brings the station back from the idle screen brings its sign and its time to dim too', () => {
    for (const [state, expected] of [['PLAYING', ['', '']], ['BUFFERING', ['loading', 'Loading']], ['PAUSED', ['paused', 'Paused']]]) {
        const did = run([load('')]);
        did.within(() => did.playerEvents.ERROR({}));
        assert.equal(did.timers.size, 0);
        did.playerState = state;
        did.within((more) => more([update('')]));
        assert.equal(did.body.classList.has('playing'), true);
        assert.deepEqual(sign(did), expected, state);
        assert.equal(did.timers.size, 1, state);
    }
});

test('the screen wanders after five minutes with nothing pressed; a press puts it back, a new song or buffering does not', () => {
    const did = run([]);
    assert.equal(did.timers.size, 0, 'the idle screen moves on its own');
    did.within((more) => more([load('')]));
    const resting = () => did.body.classList.has('resting');
    const rest = () => {
        const [timer, ...others] = did.timers.values();
        assert.deepEqual([timer.ms, others.length], [300000, 0], 'one timer, five minutes');
        did.within(() => timer.work());
        did.timers.clear();
        assert.equal(resting(), true);
    };
    const firstTimer = [...did.timers.keys()][0];
    playerEvent(did, 'PLAYING', 'PLAYING');
    assert.equal([...did.timers.keys()][0], firstTimer, 'the start of the sound does not start the time again');
    rest();

    did.within((more) => more([update('')]));
    playerEvent(did, 'BUFFERING', 'BUFFERING');
    playerEvent(did, 'PLAYING', 'PLAYING');
    assert.equal(resting(), true);

    for (const [press, name] of [
        [() => playerEvent(did, 'PAUSE', 'PAUSED'), 'a pause'],
        [() => playerEvent(did, 'PLAYING', 'PLAYING'), 'a resume'],
        [() => did.within(() => did.windowEvents.pointerdown()), 'a touch'],
        [() => did.within((more) => more([load('')])), 'another station'],
    ]) {
        press();
        assert.equal(resting(), false, name);
        rest();
    }

    did.within(() => did.playerEvents.MEDIA_FINISHED({}));
    assert.equal(resting(), false, 'the end of the station');
    assert.equal(did.timers.size, 0);
});

test('the framework ends an idle receiver: its idle timeout stays on', () => {
    assert.equal(run([]).options.disableIdleTimeout, false);
});

test('a failure on the receiver reaches the app as a kind and a bounded name, never a message', () => {
    const did = run([load('')]);
    const last = () => did.statuses.at(-1).customData.receiverError;
    did.within(() => did.playerEvents.ERROR({ detailedErrorCode: 311 }));
    assert.deepEqual(last(), { kind: 'player', name: '311' });
    did.within(() => did.playerEvents.ERROR());
    assert.deepEqual(last(), { kind: 'player', name: 'unknown' });

    did.within(() => did.windowEvents.error({ error: new TypeError('secret https://x/?token=1') }));
    assert.deepEqual(last(), { kind: 'script', name: 'TypeError' });
    did.within(() => did.windowEvents.error({ error: Object.create(null) }));
    assert.deepEqual(last(), { kind: 'script', name: 'unknown' });
    did.within(() => did.windowEvents.error());
    assert.deepEqual(last(), { kind: 'script', name: 'unknown' });

    did.within(() => did.windowEvents.unhandledrejection({ reason: new RangeError('x') }));
    assert.deepEqual(last(), { kind: 'promise', name: 'RangeError' });
    // A class name that is not a plain word (an anonymous or odd class) is not sent as it is.
    const Odd = { 'Bad name!': class {} }['Bad name!'];
    did.within(() => did.windowEvents.unhandledrejection({ reason: new Odd() }));
    assert.deepEqual(last(), { kind: 'promise', name: 'unknown' });
    // A rejection with a plain value says only its type.
    did.within(() => did.windowEvents.unhandledrejection({ reason: 'some text' }));
    assert.deepEqual(last(), { kind: 'promise', name: 'String' });
});

test('touch comes from the device, else from a coarse pointer; a device not ready yet leaves it to the pointer', () => {
    assert.equal(run([], { capabilities: 'throws', coarse: true }).touch, true);
    assert.equal(run([], { capabilities: 'none', coarse: false }).touch, false);
    assert.equal(run([], { capabilities: 'none' }).touch, false);
    const later = run([], { touch: true, capabilities: 'throws' });
    assert.equal(later.touch, false);
    later.within(() => later.contextEvents.ready());
    assert.equal(later.body.classList.has('touch'), false);
});

test('an update with no item, or before the player has media, is shown and passed on without failing', () => {
    const empty = run([{ type: 'QUEUE_UPDATE', request: { items: [] } }, { type: 'QUEUE_UPDATE', request: { items: [{}] } }]);
    assert.deepEqual(empty.results, ['request', 'request']);
    assert.deepEqual(empty.mediaInformation, []);

    const noPlayer = run([update('', 'New')], { playingMedia: null });
    assert.equal(noPlayer.title, 'New');
    assert.deepEqual(noPlayer.mediaInformation, []);
});
