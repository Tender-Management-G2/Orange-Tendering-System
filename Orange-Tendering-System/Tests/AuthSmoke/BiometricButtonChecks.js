// Loads wwwroot/js/biometric.js with a fake page and checks that setUpBiometricButtons() connects every button once.
// It catches a missing handler (for example enrollFace) or a second copy of the setup code, not camera or WebAuthn behaviour.
// Run from the web project folder: node Tests/AuthSmoke/BiometricButtonChecks.js
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync('wwwroot/js/biometric.js', 'utf8');

const buttonIds = ['btnFaceEnroll', 'btnFaceSetupLogin', 'btnFaceRemove', 'btnFaceCancel', 'btnPasskeyRegister'];
const listeners = {};
const readyHandlers = [];

function fakeElement(name) {
    return {
        addEventListener(type, handler) { (listeners[name + ':' + type] ||= []).push(handler); },
        getAttribute: () => null,
        style: {},
        classList: { add() { }, remove() { }, toggle() { } }
    };
}

const elements = {};
for (const id of buttonIds) elements[id] = fakeElement(id);
const removeButton = fakeElement('removePasskey');

const context = {
    console,
    setTimeout,
    clearTimeout,
    document: {
        getElementById: id => elements[id] || null,
        querySelectorAll: selector => (selector === '[data-remove-passkey]' ? [removeButton] : []),
        querySelector: () => null,
        addEventListener(type, handler) { if (type === 'DOMContentLoaded') readyHandlers.push(handler); },
        createElement: () => fakeElement('created'),
        head: { appendChild() { } }
    },
    window: { addEventListener(type, handler) { (listeners['window:' + type] ||= []).push(handler); }, location: {} },
    navigator: { userAgent: 'node', credentials: {} }
};
vm.createContext(context);
vm.runInContext(source, context, { filename: 'biometric.js' });
context.preloadFaceModels = () => { }; // the face models are not loaded in Node

function check(name, test) {
    test();
    console.log('PASS ' + name);
}

check('each top-level function is declared once', () => {
    const names = [...source.matchAll(/^(?:async\s+)?function\s+(\w+)/gm)].map(match => match[1]);
    const repeated = names.filter((name, index) => names.indexOf(name) !== index);
    assert.deepEqual(repeated, []);
});

check('the button handlers exist', () => {
    for (const name of ['enrollFace', 'signInWithFaceFromSetupPage', 'removeFace', 'registerThisDevice', 'removePasskey']) {
        assert.equal(typeof context[name], 'function', name + ' is missing');
    }
});

check('the setup runs once when the page is ready', () => {
    assert.equal(readyHandlers.length, 1);
    readyHandlers[0]();
});

check('every biometric button gets exactly one click handler', () => {
    for (const name of [...buttonIds, 'removePasskey']) {
        const handlers = listeners[name + ':click'] || [];
        assert.equal(handlers.length, 1, name + ' has ' + handlers.length + ' click handlers');
        assert.equal(typeof handlers[0], 'function');
    }
});

check('leaving the page turns the camera off', () => {
    assert.equal((listeners['window:pagehide'] || []).length, 1);
});
