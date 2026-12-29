// Copyright 2026 Sergiu Alexandrescu
// The RoRadio Cast receiver's script, loaded by receiver/index.html after Google's Cast framework (see the page's
// comment for what it shows). tests/receiver.test.js runs it in Node at 100 % line, branch and function coverage;
// tests/receiver.browser.test.js runs it in Chrome with the real framework.
// One function around the whole script, so nothing of it leaks into the page's global scope (the body is not indented
// for it: it is the script itself).
(function receiver() {
'use strict';

const context = cast.framework.CastReceiverContext.getInstance();
const player = context.getPlayerManager();
const byId = (id) => document.getElementById(id);

const YEAR_DIGITS = 4;

/** The year of a release date ("2015" or "2015-03-01"); empty when there is none. */
function yearOf(date) {
    return typeof date === 'string' ? date.slice(0, YEAR_DIGITS) : '';
}

/**
 * An image url from the app's metadata, only when it is http(s), normalized (quotes, spaces and newlines
 * percent-encoded) so it is safe inside CSS url("..."); anything else (javascript:, data:, junk) is none.
 */
function imageUrl(url) {
    if (typeof url !== 'string') {
        return '';
    }

    try {
        const parsed = new URL(url);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : '';
    } catch {
        return '';
    }
}

/**
 * Sets an image's source once it has loaded, so a broken url never shows a broken picture. Only the newest
 * request for an image applies: a slow old cover never replaces a newer one, nor brings back a removed one.
 */
function showImage(image, url, onShown) {
    const request = String(Number(image.dataset.request || 0) + 1);
    image.dataset.request = request;
    if (!url) {
        image.removeAttribute('src');
        return;
    }

    const probe = new Image();
    probe.onload = () => {
        if (image.dataset.request === request) {
            // The logo's outline (markTone) may have been drawn first, from its own copy: it stays.
            if (!image.classList.contains('outlined')) {
                image.src = url;
            }

            onShown(url);
        }
    };
    probe.onerror = () => {
        // A picture that does not load: none, rather than the last song's.
        if (image.dataset.request === request) {
            image.removeAttribute('src');
            onShown(null);
        }
    };
    probe.src = url;
}

/** The app's logo outline (receiver/logo-outline.js, loaded before this script). */
const { outline } = window.logoOutline;
/** The app's cover colour theme (receiver/theme.js, loaded before this script), and the one on screen. */
const { applyTheme, themeOf } = window.receiverTheme;
/** The test mode's layout report (receiver/layout-report.js). */
const { layoutNow } = window.layoutReport;
let theme = null;

/**
 * The app's logo outline (owner, 2026-12-14: the same on every platform; it replaced the receiver's own white glow):
 * the logo, measured and drawn on a CORS copy of the picture (GitHub Pages, where the app's logos are, allows it),
 * shown with its plate band and keyline (class "outlined") when it needs one, else left as it is.
 */
function markTone(image, url) {
    image.classList.remove('outlined');
    if (!url) {
        return;
    }

    const { request } = image.dataset;
    const probe = new Image();
    probe.crossOrigin = 'anonymous';
    probe.onload = () => {
        const outlined = image.dataset.request === request ? outline(probe) : '';
        if (outlined) {
            image.classList.add('outlined');
            image.src = outlined;
        }
    };
    probe.src = url;
}

/** Text from the app's JSON, or nothing for any other value. */
const text = (value) => (typeof value === 'string' ? value : '');
/** An on / off state from the app's JSON, or null for none. */
const mark = (value) => (typeof value === 'boolean' ? value : null);

/**
 * The app's data for this item: {"caption", "previous", "next", "station", "logo", "favorite", "saved"} as JSON text; a
 * plain string (older app builds) is the caption alone, with no steps. An app that sends no "favorite" or "saved" (an
 * older one, or no song known) gets no such button.
 */
function appData(customData) {
    const none = { caption: '', favorite: null, logo: '', next: false, previous: false, rects: false, saved: null, station: '', theme: null };
    if (typeof customData !== 'string') {
        return none;
    }

    // JSON may start with white space; the caption of an older app stays as it was sent (CodeRabbit, #33).
    if (customData.trimStart().startsWith('{')) {
        try {
            const data = JSON.parse(customData);
            return {
                caption: text(data.caption),
                favorite: mark(data.favorite),
                logo: text(data.logo),
                next: data.next === true,
                previous: data.previous === true,
                rects: data.rects === true,
                saved: mark(data.saved),
                station: text(data.station),
                theme: themeOf(data.theme),
            };
        } catch {
            // Not the app's JSON: a caption that starts with a brace.
        }
    }

    return { ...none, caption: customData };
}

const { Command, MessageType } = cast.framework.messages;
/** Test mode, asked for by a test sender only ({"rects": true} in its customData). */
let withRects = false;

/*
 * A radio station is live: pause and the volume, never SEEK. With SEEK declared (the framework's default) a touch
 * display drew a scrubber and a time over the system media bar that moved nothing on a live stream; the app has no
 * time bar either (owner, 2026-11-15).
 */
const baseCommands = Command.PAUSE | Command.STREAM_VOLUME | Command.STREAM_MUTE;

/** The steps the station has, as declared to the device (and reported in "shown"). */
const steps = { next: false, previous: false };

/**
 * Previous / next as the app offers them: declared only for a step the station has, so the device's own media
 * controls (smart display, Google TV, Google Home) show exactly those. LIKE in the test mode only (setTestMode).
 */
function showSteps(previous, next) {
    const commands = baseCommands | (previous ? Command.QUEUE_PREV : 0) | (next ? Command.QUEUE_NEXT : 0) | (withRects ? Command.LIKE : 0);
    player.setSupportedMediaCommands(commands, true);
    steps.next = next;
    steps.previous = previous;
}

/** A press, for the app: a media status whose customData names it (receiver/presses.js), with what else it says (`more`). */
function step(name, request, more) {
    const press = window.presses.take(name, request, more);
    // Test mode: a press taken for a repeat is reported too, so the device test sees what was dropped and why.
    report(press.skipped && !withRects ? {} : press);
}

/** The favorite and the bookmark under the station's name (receiver/song-buttons.js). */
const { handleKey, marksShown, onPress, showMarks } = window.songButtons;
/*
 * A press asks the app for a state ("on"), not for a change: every connected sender hears it, the one whose station plays
 * here acts on it, and a press that arrives twice never undoes itself. The sign changes when that app sends its new data.
 */
onPress((name, asked) => step(name, null, asked));

/** The loading and paused signs, and the wandering of a screen that stands still (receiver/play-state.js). */
const { follow, setState, showPage, showStatus, wake, watchPause } = window.playState;

/**
 * What the screen shows, for the senders: {"title", "artist", "station", "caption", "logo", "cover", "steps",
 * "defaultTitle"} in the media status's customData, so an E2E test (or the app) can check the screen without OCR.
 * "logo" and "cover" are true once the picture loaded; "defaultTitle" is true while no song is known (the title is
 * empty or the station's own name). "favorite" and "saved" are there while their buttons are.
 */
function shownNow() {
    const title = byId('title').textContent;
    const station = byId('stationName').textContent;
    return {
        artist: byId('artist').textContent,
        caption: byId('captionText').textContent,
        cover: byId('cover').hasAttribute('src'),
        defaultTitle: !title || title === station,
        logo: byId('station').querySelector('img').hasAttribute('src'),
        station,
        steps: { ...steps },
        theme,
        title,
        ...marksShown(),
        ...(withRects ? layoutNow() : {}),
    };
}


/**
 * Tells the senders what the screen shows now; a step press carries it too (stepPress). Request id 0 is the Cast
 * protocol's unsolicited status, to every sender. Older apps read only {"step", "stepId"} and ignore the rest.
 */
function report(stepPress = {}) {
    player.broadcastStatus(false, 0, { ...stepPress, shown: shownNow() });
}

/** The blurred backdrop of `url`, or none: no backdrop from the last song when this one has no picture. */
function showBackdrop(url) {
    const backdrop = byId('backdrop');
    backdrop.style.backgroundImage = url ? `url("${url}")` : '';
    backdrop.classList.toggle('shown', Boolean(url));
    report();
}

/** The song's texts fitted to its column, and its year's line (receiver/fit.js, loaded before this script). */
const { fitSong, setYear } = window.songFit;

/** The song's text, the station's name and the caption. */
function showText(metadata, data) {
    // The station's name once (owner, 2026-11-14): with no song the app sends it as title and artist too, and "Pro FM"
    // showed three times. A field that is only the station's name is left out; a song's own fields may repeat each
    // other (a title, album and artist that are the same string are the song's data).
    const station = data.station.trim().toLowerCase();
    const notStation = (value) => ((value || '').trim().toLowerCase() === station ? '' : value || '');
    byId('title').textContent = notStation(metadata.title || metadata.songName);
    byId('artist').textContent = notStation(metadata.artist || metadata.subtitle);
    byId('album').textContent = notStation(metadata.albumName);
    setYear(yearOf(metadata.releaseDate));
    byId('stationName').textContent = data.station;
    showCaption(data.caption);
}

/** The live caption on its own line, or none. */
function showCaption(caption) {
    byId('captionText').textContent = caption;
    byId('captions').classList.toggle('empty', !caption);
    document.body.classList.toggle('captioned', Boolean(caption));
}

/**
 * The pictures. The app sends [cover, station logo] when the song has a cover, and [station logo] alone when it has
 * none: the logo then takes the cover's place, whole, and is not shown twice. Since 2.4.5 the customData also names
 * the station and its logo, so the logo shows beside the cover whatever the images hold. Only http(s) pictures,
 * normalized (imageUrl): the cover, the logo and so the backdrop's CSS url.
 */
function showPictures(metadata, data) {
    const images = metadata.images || [];
    const cover = imageUrl(images[0] && images[0].url);
    const dataLogo = imageUrl(data.logo);
    const logo = imageUrl(images[1] && images[1].url) || (dataLogo === cover ? '' : dataLogo);
    byId('cover').classList.toggle('logo', Boolean(cover) && !logo);
    if (!cover) {
        // No picture in the cover's place: the station's logo blurred behind (the app's customData), else none.
        showBackdrop(logo || null);
    }

    // A cover that does not load leaves the station's logo as the backdrop, not none (CodeRabbit, #46).
    showImage(byId('cover'), cover, (shown) => showBackdrop(shown || logo || null));
    showLogo(logo, data.station, byId('cover').classList.contains('logo') ? cover : '');
}

/** The station's logo beside the cover (or the logo in the cover's place), each with its tone measured. */
function showLogo(logo, station, coverLogo) {
    const image = byId('station').querySelector('img');
    byId('station').classList.toggle('empty', !logo && !station);
    // The logo's line takes its full height once the logo has loaded: the song's texts are fitted again above it.
    showImage(image, logo, () => {
        fitSong();
        report();
    });
    markTone(image, logo);
    markTone(byId('cover'), coverLogo);
}

/** A press on the device's own controls that has no button here yet, told to the test sender and passed on. */
function reportUserAction(request) {
    report({ userAction: request.userAction });
    return request;
}

/**
 * The test mode on or off. It alone also asks how a television's remote could reach the page: every key the page gets is
 * told to the senders (keydown, below), and LIKE is declared (showSteps) with what the device makes of it.
 */
function setTestMode(on) {
    if (on !== withRects) {
        withRects = on;
        player.setMessageInterceptor(MessageType.USER_ACTION, on ? reportUserAction : null);
    }
}

/** The item's modes: the test mode, and the app's cover colour theme (or the default look without one). */
function applyModes(data) {
    setTestMode(data.rects);
    ({ theme } = data);
    applyTheme(theme);
}

/** Draws the song of `media`: its metadata, its pictures (the cover, then the station's logo), its caption. */
function show(media) {
    const metadata = media.metadata || {};
    const data = appData(media.customData);
    applyModes(data);
    showText(metadata, data);
    showMarks(data);
    showSteps(data.previous, data.next);
    showPictures(metadata, data);
    // The song's screen shows first: hidden (the idle screen), the texts measured nothing and never shrank (#46).
    showPage();
    fitSong();
    report();
}

/** The app's song update: drawn here, and the player's media information follows for the senders' notifications. */
function updateSong(media) {
    show(media);
    // A song that brings the page back from the idle screen (after a failure the player got over) has a sign, and a
    // time to wander, too.
    follow(player.getPlayerState());
    const playing = player.getMediaInformation();
    if (playing) {
        // The new song's metadata whole: an album or a year the new song has none of must not stay.
        playing.metadata = media.metadata;
        playing.customData = media.customData;
        player.setMediaInformation(playing, true);
    }
}

/**
 * A station is a live stream whatever a sender says: LIVE, no duration, so the device draws no time and no scrubber.
 */
function asLive(media) {
    media.streamType = 'LIVE';
    delete media.duration;
}

/** A LOAD: the station starts, as a live stream; its song is shown with it. */
player.setMessageInterceptor(MessageType.LOAD, (request) => {
    if (request.media) {
        asLive(request.media);
        show(request.media);
        setState('loading');
        // Also from one station straight to the next, which is loading after loading or after playing.
        wake();
    }

    return request;
});

/**
 * Every media status the page sends says what the screen shows, a sender's GET_STATUS answer too: a sender (or a
 * test) asks at any time, without waiting for the next change. A status that already carries custom data (a step
 * press) keeps it. A live station has no range to seek in: none is reported.
 */
player.setMessageInterceptor(MessageType.MEDIA_STATUS, (status) => {
    status.customData ||= { shown: shownNow() };
    delete status.liveSeekableRange;
    if (status.media) {
        asLive(status.media);
    }

    return status;
});

/**
 * A song change or a caption (the app's QUEUE_UPDATE of the item playing): shown here, and given to the player's
 * media information so the senders' notifications and the Google Home app show the new song too.
 */
player.setMessageInterceptor(MessageType.QUEUE_UPDATE, (request) => {
    // A sender's previous / next (the Google Home app, an Android notification) is a jump in the queue: the app steps
    // instead, and loads the station it reaches.
    if (request.jump === 1 || request.jump === -1) {
        step(request.jump === 1 ? 'next' : 'previous', request);
        return null;
    }

    const media = request.items && request.items[0] && request.items[0].media;
    if (media && media.metadata) {
        updateSong(media);
    }

    return request;
});

/*
 * The device's own previous / next (a smart display's touch controls, Google TV's remote, the Assistant) reach the
 * page as a QUEUE_UPDATE jump, above. No interceptor for QUEUE_NEXT / QUEUE_PREV: the framework names them in
 * MessageType but throws "Unknown message type" for an interceptor, which stopped this script before context.start(),
 * so the page never answered the launch and the app fell back to the Default Media Receiver (Pixel Tablet, 2026-11-14).
 */

const { EventType } = cast.framework.events;

for (const type of [EventType.PLAYER_LOAD_COMPLETE, EventType.BUFFERING, EventType.PLAYING, EventType.PAUSE]) {
    player.addEventListener(type, () => follow(player.getPlayerState()));
}

/*
 * A station's stream starts to load. The end of the station it replaces came just before, after the LOAD: as an ERROR
 * when that one had not sounded yet, which put the idle screen up. The new station's page again, before that is drawn.
 */
player.addEventListener(EventType.PLAYER_LOADING, () => {
    showPage();
    setState('loading');
});

/*
 * The station ended: the idle screen again, saying why when its stream failed. INTERRUPTED is the end of a playing
 * station that another LOAD replaced: the new station is on screen already, and stays there.
 */
player.addEventListener(EventType.MEDIA_FINISHED, (event) => {
    const reason = event && event.endedReason;
    if (reason !== 'INTERRUPTED') {
        showStatus(reason === 'ERROR');
    }
});
player.addEventListener(EventType.ERROR, (event) => {
    showStatus(true);
    reportError('player', event && event.detailedErrorCode);
});

/**
 * What failed on the receiver, for the app's diagnostics (2.7.0): the kind (`script`, `promise`, `player`) and a bounded
 * name (an error class such as TypeError, or the framework's detailed error code), never a message, a url or a station.
 * The app reads `receiverError` from the status's custom data and counts it (CastReceiverError).
 */
function reportError(kind, name) {
    const known = typeof name === 'number' || (typeof name === 'string' && /^[A-Za-z]{1,40}$/u.test(name));
    report({ receiverError: { kind, name: known ? String(name) : 'unknown' } });
}

const errorName = (error) => (error && error.constructor && error.constructor.name) || '';
window.addEventListener('error', (event) => reportError('script', errorName(event && event.error)));
window.addEventListener('unhandledrejection', (event) => reportError('promise', errorName(event && event.reason)));

/*
 * No play, pause, previous or next of the page's own: a touch display (Pixel Tablet) always draws its system media bar
 * (progress, LIVE, the output chip, previous / pause / next) over the page's bottom, whatever the receiver declares. Its
 * previous / next reach the page as a QUEUE_UPDATE jump (above), so a second set of buttons only duplicated them. The
 * bar has no favorite and no bookmark: those two are the page's (receiver/song-buttons.js).
 */

/** Whether this device takes touch (Pixel Tablet, Nest Hub): the page then keeps clear of the system media bar. */
function isTouch() {
    try {
        const capabilities = context.getDeviceCapabilities() || {};
        if (capabilities[cast.framework.system.DeviceCapabilities.TOUCH_INPUT_SUPPORTED]) {
            return true;
        }
    } catch {
        // Not ready yet, or off a device: the pointer decides.
    }

    return typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
}

const markTouch = () => document.body.classList.toggle('touch', isTouch());
context.addEventListener(cast.framework.system.EventType.READY, markTouch);
markTouch();
// The touch layout and the screen's size change the room a text has: fitted again.
window.addEventListener('resize', fitSong);
// A touch on a wandering page puts it back in its place.
window.addEventListener('pointerdown', wake);
// A key for the two buttons moves along them, presses one, and wakes the page as a touch does; any other is not touched.
window.addEventListener('keydown', (event) => {
    if (withRects) {
        report({ key: event.key });
    }

    if (handleKey(event)) {
        wake();
    }
});

// The page's own media element: with Google's cast-media-player a touch display drew its default audio UI (the
// station's name twice, no logo) over this page (Pixel Tablet, 2026-11-14).
// Watched before the framework has it, so the page hears of a new stream first.
const onStatus = watchPause(byId('media'));
player.addEventListener(EventType.MEDIA_STATUS, () => onStatus(player.getPlayerState()));
player.setMediaElement(byId('media'));

const options = new cast.framework.CastReceiverOptions();
/*
 * How long a silent sender (a phone asleep) keeps its connection, an hour: not how long the receiver stays idle.
 * A shorter time would cut the phone off from a station that plays on.
 */
options.maxInactivity = 3600;
/*
 * The framework's own idle timeout ends the receiver: 5 minutes with no station (or one that failed or never started),
 * 20 minutes paused, never while a station plays or buffers again. Said here so that nobody turns it off unseen;
 * tests/receiver.browser.test.js holds the real framework to it.
 */
options.disableIdleTimeout = false;
// Live radio from the start: no SEEK before the first station's steps are declared.
options.supportedCommands = baseCommands;
// This page is the touch UI (Cast's smart display guide): no default controls or opaque scrim over it.
options.uiConfig = new cast.framework.ui.UiConfig();
options.uiConfig.touchScreenOptimizedApp = true;
context.start(options);
}());
