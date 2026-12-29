// Copyright 2026 Sergiu Alexandrescu
// The page's two buttons, under the station's name: the station's favorite (the app's star) and the song's bookmark,
// outlined when off and filled when on. The app sends their state ("favorite" and "saved" in its customData); a state it
// does not send has no button. A press changes nothing here: receiver.js tells the app, and the sign follows once the
// app sends its new state. Loaded by receiver/index.html before receiver.js.
(function songButtons() {
'use strict';

const byId = (id) => document.getElementById(id);

/** The buttons from left to right: their ids, which are also the names of their presses. */
const NAMES = ['favorite', 'bookmark'];
/** A television remote's or a keyboard's way along them. */
const ARROWS = new Map([['ArrowLeft', -1], ['ArrowRight', 1]]);

/** Each button's state as the app sent it: true, false, or null for no button. */
const marks = { bookmark: null, favorite: null };

/** The buttons as the app's data has them. */
function showMarks({ favorite, saved }) {
    marks.favorite = favorite;
    marks.bookmark = saved;
    for (const name of NAMES) {
        const button = byId(name);
        button.hidden = marks[name] === null;
        button.setAttribute('aria-pressed', String(marks[name] === true));
    }
}

/** The state of the buttons on the page, by the names the app sent them with; one that is not there is left out. */
function marksShown() {
    return {
        ...(marks.favorite === null ? {} : { favorite: marks.favorite }),
        ...(marks.bookmark === null ? {} : { saved: marks.bookmark }),
    };
}

/** What a button's state is of, as the page shows it: the station, or its song. */
const ABOUT = { bookmark: ['stationName', 'title', 'artist'], favorite: ['stationName'] };

/**
 * Calls `press` with a pressed button's name and what the press asks for: the opposite of its sign ("on"), and "about",
 * the station or song it is for.
 */
function onPress(press) {
    NAMES.forEach((name) => byId(name).addEventListener('click', () => {
        press(name, { about: JSON.stringify(ABOUT[name].map((id) => byId(id).textContent)), on: !marks[name] });
    }));
}

/** Enter on a button: the browser would click it as well, and again for as long as the key is held. */
function enter(button, event) {
    event.preventDefault();
    if (!event.repeat) {
        button.click();
    }
}

/**
 * Left and right move the focus between the buttons (the first press goes to the first one), Enter presses the one that
 * has it. Whether the key was for them: any other key, and every key on the idle screen, is left alone.
 */
function handleKey(event) {
    const buttons = document.body.classList.contains('playing') ? NAMES.map(byId).filter((button) => !button.hidden) : [];
    const at = buttons.indexOf(document.activeElement);
    if (ARROWS.has(event.key) && buttons.length > 0) {
        const next = at < 0 ? 0 : at + ARROWS.get(event.key);
        buttons[Math.min(Math.max(next, 0), buttons.length - 1)].focus();
        return true;
    }

    if (event.key === 'Enter' && at >= 0) {
        enter(buttons[at], event);
        return true;
    }

    return false;
}

window.songButtons = { handleKey, marksShown, onPress, showMarks };
}());
